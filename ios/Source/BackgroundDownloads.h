#import "TransferPolicy.h"
#import <TargetConditionals.h>

// The session owns the network request. Store only library metadata and task
// identity locally, never a copy of the file link, cookies or browser request.
static NSString *const WPBackgroundID=@"com.ashwolf.watchpath.offline.v1";
static NSString *const WPManifest=@"transfer.plist";
static BOOL WPQueueDirectory(NSURL *dir){
 if(!dir)return NO;
 NSDictionary *attributes=nil;
#if TARGET_OS_IOS
 attributes=@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication};
#endif
 return [NSFileManager.defaultManager createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:attributes error:nil];
}
@interface WPPending : NSObject
@property(nonatomic,strong) NSURL *folder;
@property(nonatomic,copy) NSDictionary *record;
@property(nonatomic,strong) WPJob *job;
@property(nonatomic,strong) NSURLSessionDownloadTask *task;
@property(nonatomic,assign) BOOL delivered;
@property(nonatomic,assign) BOOL checkedHeaders;
@property(nonatomic,assign) NSTimeInterval lastUpdate;
@end
@implementation WPPending
- (NSURL*)destination {return [self.folder URLByAppendingPathComponent:self.record[@"file"]];}
- (NSURL*)completedFile {
 // A generic octet-stream may have been recognized as Matroska during validation.
 NSURL *source=[self.folder URLByAppendingPathComponent:@"source.mkv"];
 for(NSURL *url in @[source,self.destination])
  if([NSFileManager.defaultManager fileExistsAtPath:url.path])return url;
 return nil;
}
- (BOOL)matches:(NSURLSessionTask*)task {
 return task.taskIdentifier==[self.record[@"task"] unsignedIntegerValue]&&
  (!task.taskDescription.length||[task.taskDescription isEqual:self.folder.lastPathComponent]);
}
- (BOOL)accepts:(NSURLResponse*)response size:(long long)length {
 long long expected=[self.record[@"expected"] longLongValue];
 return length>0&&(expected<=0||length==expected)&&
  (response.expectedContentLength<=0||length==response.expectedContentLength)&&
  (WPMediaResponse(response,self.record[@"name"])||WPMediaResponse(response,response.suggestedFilename));
}
- (NSString*)checkHeaders:(NSURLResponse*)response {
 if(!response||self.checkedHeaders)return nil;
 NSString *problem=WPServerError(response);
 if(problem)return problem;
 long long size=response.expectedContentLength;
 long long known=[self.record[@"expected"] longLongValue];
 if(known>0&&size>0&&size!=known)return @"The file size changed. Choose a fresh link.";
 NSNumber *space=nil;
#if TARGET_OS_IOS
 [self.folder getResourceValue:&space forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
#endif
 BOOL mkv=WPMatroska(response,response.suggestedFilename)||[self.record[@"file"] isEqual:@"source.mkv"];
 if(!WPSpaceAvailable(space,MAX(known,size),mkv))return mkv?@"Not enough space. MKV needs about twice its size to prepare.":@"Not enough space. Choose a smaller video.";
 self.checkedHeaders=YES;
 return nil;
}
- (void)report:(long long)received total:(long long)total {
 // App activation and task restoration can report zero before the first
 // network byte. Don't turn that into progress or suppress the stall timer.
 if(received<=0)return;
 if(self.job.retryInApp){self.job.retryInApp=nil;[self.job changed];}
 NSTimeInterval now=NSProcessInfo.processInfo.systemUptime;
 if(self.lastUpdate&&now-self.lastUpdate<0.4&&received!=total)return;
 self.lastUpdate=now;
 [self.job bytes:received total:total>0?total:[self.record[@"expected"] longLongValue]];
}
@end

// All session callbacks, cancellation, restoration and library updates are
// serialized on the main queue. Move the temporary file before returning to iOS.
@interface WPBackground : NSObject <NSURLSessionDownloadDelegate>
@property(nonatomic,strong) NSURL *root;
@property(nonatomic,strong) NSURLSession *session;
@property(nonatomic,strong) NSMutableDictionary<NSNumber*,WPPending*> *pending;
@property(nonatomic,copy) void (^eventsDone)(void);
@property(nonatomic,copy) void (^prepare)(WPPending*);
@property(nonatomic,assign) BOOL foreground;
@property(nonatomic,assign) BOOL inApp;
@property(nonatomic,strong) WPBackground *retryManager;
- (NSString*)enqueue:(NSURLRequest*)request item:(NSDictionary*)item name:(NSString*)name file:(NSString*)file expected:(long long)size;
@end
@implementation WPBackground
+ (instancetype)shared {
 static WPBackground *manager;
 if(!manager)manager=[WPBackground new];
 return manager;
}
- (instancetype)init {
 if((self=[super init])){
  self.pending=[NSMutableDictionary new];
  NSURL *base=[NSFileManager.defaultManager URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask].firstObject;
  self.root=[base URLByAppendingPathComponent:@"PendingDownloads" isDirectory:YES];
 }
 return self;
}
- (void)stop:(WPPending*)entry reason:(NSString*)reason {
 NSNumber *key=entry.record[@"task"];
 if(!key||self.pending[key]!=entry)return;
 [self.pending removeObjectForKey:key];
 [entry.task cancel];
 [NSFileManager.defaultManager removeItemAtURL:entry.folder error:nil];
 [entry.job finish:reason];
}
- (WPBackground*)foregroundTransfers {
 if(!self.retryManager){
  WPBackground *manager=[WPBackground new];
  manager.inApp=YES;manager.foreground=YES;manager.prepare=self.prepare;
  manager.root=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:@"WatchPathTransfers"] isDirectory:YES];
  NSURLSessionConfiguration *config=NSURLSessionConfiguration.ephemeralSessionConfiguration;
  config.waitsForConnectivity=NO;config.timeoutIntervalForRequest=30;
  config.HTTPCookieStorage=nil;config.HTTPShouldSetCookies=NO;
  config.URLCredentialStorage=nil;config.URLCache=nil;
  manager.session=[NSURLSession sessionWithConfiguration:config delegate:manager delegateQueue:NSOperationQueue.mainQueue];
  self.retryManager=manager;
 }
 return self.retryManager;
}
- (void)offerRetry:(WPPending*)entry {
 if(!entry.task||entry.delivered||entry.lastUpdate||entry.job.retryInApp||self.pending[entry.record[@"task"]]!=entry)return;
 if(entry.task.countOfBytesReceived>0){
  [entry report:entry.task.countOfBytesReceived total:entry.task.countOfBytesExpectedToReceive];return;
 }
 if(self.inApp){
  [self stop:entry reason:@"No data after 45 seconds. Choose another server or quality, or try a different network."];return;
 }
 NSURLRequest *original=entry.task.originalRequest;
 NSURLRequest *request=WPBackgroundGET(original,original.URL);
 if(!request){
  [entry.job update:@"No data yet. Cancel to choose another file." fraction:-1];return;
 }
 __weak WPPending *weak=entry;
 entry.job.retryInApp=^{
  WPPending *current=weak;
  if(!current.task||current.delivered||current.lastUpdate||self.pending[current.record[@"task"]]!=current)return;
  if(current.task.countOfBytesReceived>0){
   [current report:current.task.countOfBytesReceived total:current.task.countOfBytesExpectedToReceive];return;
  }
  NSDictionary *r=current.record;
  [self stop:current reason:nil];
  NSString *problem=[[self foregroundTransfers] enqueue:request item:r[@"item"] name:r[@"name"] file:r[@"file"] expected:[r[@"expected"] longLongValue]];
  if(problem)[[WPJob start:r[@"item"] cancel:nil] finish:problem];
 };
 [entry.job update:@"No data yet. Wait or retry with WatchPath open." fraction:-1];
 [entry.job changed];
}
- (void)watchForFirstByte:(WPPending*)entry {
 __weak WPPending *weak=entry;
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,(self.inApp?45LL:20LL)*NSEC_PER_SEC),dispatch_get_main_queue(),^{
  [self offerRetry:weak];
 });
}
- (WPPending*)attach:(NSDictionary*)record folder:(NSURL*)dir {
 NSNumber *key=record[@"task"];
 NSDictionary *item=record[@"item"];
 if(![key isKindOfClass:NSNumber.class]||self.pending[key]||
    ![item isKindOfClass:NSDictionary.class]||![item[@"scope"] isKindOfClass:NSString.class]||
    ![item[@"path"] isKindOfClass:NSString.class]||![record[@"name"] isKindOfClass:NSString.class]||
    ![record[@"expected"] isKindOfClass:NSNumber.class]||
    ![@[@"video.mp4",@"video.mov",@"source.mkv"] containsObject:record[@"file"]])return nil;
 WPPending *entry=[WPPending new];entry.record=record;entry.folder=dir;
 __weak WPPending *weak=entry;
 entry.job=[WPJob start:item cancel:^{[self stop:weak reason:nil];}];
 if(!entry.job)return nil;
 self.pending[key]=entry;entry.job.backgroundDownload=!self.inApp;
 [entry.job update:self.inApp?@"Connecting · Keep WatchPath open":@"Background · Connecting to file server…" fraction:-1];
 return entry;
}
- (void)ready:(WPPending*)entry {
 entry.delivered=YES;
 if(entry.job.retryInApp){entry.job.retryInApp=nil;[entry.job changed];}
 if(!self.foreground||!self.prepare){
  [entry.job update:@"Downloaded · Open WatchPath to finish" fraction:1];return;
 }
 [self.pending removeObjectForKey:entry.record[@"task"]];
 entry.task=nil;
 self.prepare(entry);
}
- (void)activate {
 self.foreground=YES;
 for(WPPending *entry in self.pending.allValues){
  if(entry.delivered)[self ready:entry];
  else if(entry.task)[entry report:entry.task.countOfBytesReceived total:entry.task.countOfBytesExpectedToReceive];
 }
}
- (void)restore {
 NSFileManager *fm=NSFileManager.defaultManager;
 NSURL *root=self.root;
 if(WPQueueDirectory(root)){
  [root setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil];
  for(NSURL *dir in [fm contentsOfDirectoryAtURL:root includingPropertiesForKeys:nil options:0 error:nil]){
   if(![[NSUUID alloc] initWithUUIDString:dir.lastPathComponent])continue;
   NSDictionary *record=[NSDictionary dictionaryWithContentsOfURL:[dir URLByAppendingPathComponent:WPManifest]];
   WPPending *entry=[self attach:record folder:dir];
   if(entry.completedFile)[self ready:entry];
  }
 }
}
- (void)connect {
 if(self.session)return;
 [self restore];
 NSURLSessionConfiguration *config=[NSURLSessionConfiguration backgroundSessionConfigurationWithIdentifier:WPBackgroundID];
 config.discretionary=NO;config.sessionSendsLaunchEvents=YES;
 config.HTTPCookieStorage=nil;config.HTTPShouldSetCookies=NO;
 config.URLCredentialStorage=nil;config.URLCache=nil;
 self.session=[NSURLSession sessionWithConfiguration:config delegate:self delegateQueue:NSOperationQueue.mainQueue];
 NSArray *restored=self.pending.allValues;
 [self.session getAllTasksWithCompletionHandler:^(NSArray<__kindof NSURLSessionTask*> *tasks){
  dispatch_async(dispatch_get_main_queue(),^{
   for(NSURLSessionDownloadTask *task in tasks){
    WPPending *entry=self.pending[@(task.taskIdentifier)];
    if(![entry matches:task]){[task cancel];continue;}
    if(entry.delivered)continue;
    entry.task=task;
    [entry report:task.countOfBytesReceived total:task.countOfBytesExpectedToReceive];
    [self watchForFirstByte:entry];
    if(task.state==NSURLSessionTaskStateSuspended)[task resume];
   }
   // Allow terminal delegate events already enqueued by iOS to deliver first.
   dispatch_after(dispatch_time(DISPATCH_TIME_NOW,5*NSEC_PER_SEC),dispatch_get_main_queue(),^{
    for(WPPending *entry in restored)
     if(!entry.task&&!entry.delivered)[self stop:entry reason:@"Download interrupted. Choose the file again."];
   });
  });
 }];
}
- (NSString*)enqueue:(NSURLRequest*)request item:(NSDictionary*)item name:(NSString*)name file:(NSString*)file expected:(long long)size {
 WPJob *existing=[WPJob matching:item];
 if(existing&&!existing.failed)return @"Already downloading. Check Downloads.";
 NSURL *dir=[self.root URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
 if(!WPQueueDirectory(dir))return @"Couldn’t open storage for a background download.";
 NSURLSessionDownloadTask *task=[self.session downloadTaskWithRequest:request];
 task.taskDescription=dir.lastPathComponent;
 NSDictionary *record=@{@"item":item,@"name":name,@"file":file,@"expected":@(size),@"task":@(task.taskIdentifier)};
 if(![record writeToURL:[dir URLByAppendingPathComponent:WPManifest] atomically:YES]||![self attach:record folder:dir]){
  [task cancel];[NSFileManager.defaultManager removeItemAtURL:dir error:nil];
  return @"Couldn’t queue this file. Choose Save in App.";
 }
 self.pending[@(task.taskIdentifier)].task=task;
 [task resume];
 [self watchForFirstByte:self.pending[@(task.taskIdentifier)]];
 return nil;
}
- (void)URLSession:(NSURLSession*)session task:(NSURLSessionTask*)task willPerformHTTPRedirection:(NSHTTPURLResponse*)response newRequest:(NSURLRequest*)request completionHandler:(void (^)(NSURLRequest*))answer {
 answer(WPTransferURL(request.URL)?request:nil);
}
- (void)URLSession:(NSURLSession*)session taskIsWaitingForConnectivity:(NSURLSessionTask*)task {
 WPPending *entry=self.pending[@(task.taskIdentifier)];
 if([entry matches:task]&&!entry.delivered&&!entry.job.retryInApp)
  [entry.job update:@"Waiting for a network connection…" fraction:-1];
}
- (void)URLSession:(NSURLSession*)session downloadTask:(NSURLSessionDownloadTask*)task didWriteData:(int64_t)amount totalBytesWritten:(int64_t)received totalBytesExpectedToWrite:(int64_t)total {
 WPPending *entry=self.pending[@(task.taskIdentifier)];
 if(![entry matches:task]||entry.delivered)return;
 entry.task=task;
 NSString *problem=[entry checkHeaders:task.response];
 if(problem){[self stop:entry reason:problem];return;}
 [entry report:received total:total];
}
- (void)URLSession:(NSURLSession*)session downloadTask:(NSURLSessionDownloadTask*)task didFinishDownloadingToURL:(NSURL*)location {
 WPPending *entry=self.pending[@(task.taskIdentifier)];
 if(![entry matches:task]||entry.delivered)return;
 entry.task=nil;
 NSString *problem=[entry checkHeaders:task.response];
 if(problem){[self stop:entry reason:problem];return;}
 NSNumber *size=nil;[location getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
 if(![entry accepts:task.response size:size.longLongValue]){
  [self stop:entry reason:@"The file is incomplete or unsupported. Choose a different server or quality."];return;
 }
 if(![NSFileManager.defaultManager moveItemAtURL:location toURL:entry.destination error:nil]){
  [self stop:entry reason:@"Couldn’t keep the file. Check iPhone storage and try again."];return;
 }
 [self ready:entry];
}
- (void)URLSession:(NSURLSession*)session task:(NSURLSessionTask*)task didCompleteWithError:(NSError*)error {
 WPPending *entry=self.pending[@(task.taskIdentifier)];
 if(![entry matches:task]||entry.delivered)return;
 entry.task=nil;
 [self stop:entry reason:WPServerError(task.response)?:WPTransferError(error)];
}
- (void)URLSessionDidFinishEventsForBackgroundURLSession:(NSURLSession*)session {
 void (^done)(void)=self.eventsDone;self.eventsDone=nil;
 if(done)dispatch_async(dispatch_get_main_queue(),done);
}
@end
