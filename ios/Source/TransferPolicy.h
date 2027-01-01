#import <Foundation/Foundation.h>
static BOOL WPHTTPS(NSURL *u){
 return [u.scheme isEqual:@"https"]&&u.host.length&&!u.user&&!u.password&&(!u.port||u.port.integerValue==443);
}
static BOOL WPPickerURL(NSURL *u){
 return WPHTTPS(u)&&[u.host isEqual:@"bingeapi.st"]&&[u.path hasPrefix:@"/download/"];
}
static BOOL WPTransferURL(NSURL *u){
 return WPHTTPS(u)&&([u.host isEqual:@"bingeapi.st"]||[u.host isEqual:@"111477.xyz"]||[u.host hasSuffix:@".111477.xyz"]);
}
static BOOL WPFileCandidate(NSURL *u){
 if(!WPTransferURL(u)||WPPickerURL(u)||[u.path hasPrefix:@"/embed/"])return NO;
 return ![u.host isEqual:@"bingeapi.st"]||[@[@"mp4",@"mov",@"m4v",@"mkv"] containsObject:u.pathExtension.lowercaseString]||[u.path containsString:@"/file/"];
}
// Only repeat a direct GET after the user has confirmed the file. Background
// sessions follow redirects automatically, so never forward browser headers.
static NSURLRequest *WPBackgroundRequest(NSURLRequest *original,NSURLResponse *response){
 if(![original.HTTPMethod isEqual:@"GET"]||original.HTTPBody||original.HTTPBodyStream||
    !WPTransferURL(original.URL)||!WPTransferURL(response.URL)||WPPickerURL(response.URL)||
    [original valueForHTTPHeaderField:@"Authorization"]||[original valueForHTTPHeaderField:@"Range"])return nil;
 NSMutableURLRequest *request=[NSMutableURLRequest requestWithURL:response.URL];
 request.HTTPShouldHandleCookies=NO;
 request.cachePolicy=NSURLRequestReloadIgnoringLocalCacheData;
 return request;
}
// The verification widget uses local documents as subframes only.
static BOOL WPTransferFrameURL(NSURL *u){
 return WPTransferURL(u)||[u.absoluteString isEqual:@"about:blank"]||[u.absoluteString isEqual:@"about:srcdoc"]||
  (WPHTTPS(u)&&[u.host isEqual:@"challenges.cloudflare.com"]);
}
static BOOL WPImportURL(NSURL *u){
 return u.isFileURL&&[@[@"mp4",@"mov",@"m4v",@"mkv"] containsObject:u.pathExtension.lowercaseString];
}
static BOOL WPMatroska(NSURLResponse *r,NSString *name){
 return [name.pathExtension.lowercaseString isEqual:@"mkv"]||[r.URL.pathExtension.lowercaseString isEqual:@"mkv"]||
   [@[@"video/x-matroska",@"video/matroska",@"application/x-matroska",@"video/mkv"] containsObject:r.MIMEType.lowercaseString?:@""];
}
static BOOL WPSpaceAvailable(NSNumber *free,long long size,BOOL mkv){
 if(!free)return YES;
 return free.longLongValue>=67108864LL&&MAX(0,size)<=(free.longLongValue-67108864LL)/(mkv?2:1);
}
static BOOL WPPopupURL(NSURL *source,NSURL *target){
 return WPTransferURL(source)&&(WPTransferURL(target)||[target.absoluteString isEqual:@"about:blank"]);
}
static BOOL WPMediaResponse(NSURLResponse *r,NSString *name){
 if(!WPTransferURL(r.URL))return NO;
 if([r isKindOfClass:NSHTTPURLResponse.class]&&[(NSHTTPURLResponse*)r statusCode]!=200)return NO;
 NSString *mime=r.MIMEType.lowercaseString?:@"";
 if([@[@"video/mp4",@"video/x-m4v",@"video/quicktime",@"video/x-matroska",@"video/matroska",@"application/x-matroska",@"video/mkv"] containsObject:mime])return YES;
 if(![@[@"application/octet-stream",@"binary/octet-stream",@"application/download",@"application/x-download",@"application/force-download",@"application/mp4",@""] containsObject:mime])return NO;
 NSString *ext=name.pathExtension.length?name.pathExtension:r.URL.pathExtension;
 if(!ext.length&&[r isKindOfClass:NSHTTPURLResponse.class]){
  NSString *disposition=[(NSHTTPURLResponse*)r valueForHTTPHeaderField:@"Content-Disposition"];
  if([disposition.lowercaseString hasPrefix:@"attachment"])return YES;
 }
 return [@[@"mp4",@"m4v",@"mov",@"mkv"] containsObject:ext.lowercaseString];
}

// Main-thread transfer records live independently of the selected tab. No URLs
// or provider cookies are stored in the library or sent to account sync.
static NSString *const WPTransfersChanged=@"WPTransfersChanged";
static NSString *const WPTransferProgress=@"WPTransferProgress";
@interface WPJob : NSObject
@property(nonatomic,copy) NSDictionary *item;
@property(nonatomic,copy) NSString *message;
@property(nonatomic,assign) double fraction;
@property(nonatomic,copy) void (^cancel)(void);
@property(nonatomic,assign) BOOL failed;
@property(nonatomic,assign) BOOL backgroundDownload;
@end
@implementation WPJob
+ (NSMutableArray<WPJob*>*)all {
 static NSMutableArray *jobs;
 if(!jobs)jobs=[NSMutableArray new];
 return jobs;
}
+ (NSArray<WPJob*>*)forScope:(NSString*)scope {
 NSMutableArray *result=[NSMutableArray new];
 for(WPJob *j in self.all)if([j.item[@"scope"] isEqual:scope])[result addObject:j];
 return result;
}
+ (WPJob*)matching:(NSDictionary*)item {
 for(WPJob *j in [self forScope:item[@"scope"]])if([j.item[@"path"] isEqual:item[@"path"]])return j;
 return nil;
}
- (void)changed {
 [NSNotificationCenter.defaultCenter postNotificationName:WPTransfersChanged object:self];
}
+ (WPJob*)start:(NSDictionary*)item cancel:(void(^)(void))cancel {
 WPJob *old=[self matching:item];
 if(old&&!old.failed)return nil;
 if(old)[self.all removeObject:old];
 WPJob *job=[WPJob new];job.item=item;job.cancel=cancel;job.message=@"Starting…";job.fraction=-1;
 [self.all insertObject:job atIndex:0];[job changed];return job;
}
- (void)update:(NSString*)message fraction:(double)fraction {
 self.fraction=fraction;self.message=message;
 [NSNotificationCenter.defaultCenter postNotificationName:WPTransferProgress object:self];
}
- (void)bytes:(long long)count total:(long long)total {
 count=MAX(0,count);
 double fraction=total>0?MIN(1.,(double)count/total):-1;
 NSString *done=[NSByteCountFormatter stringFromByteCount:count countStyle:NSByteCountFormatterCountStyleFile];
 NSString *detail=total>0?[NSString stringWithFormat:@"%ld%%  ·  %@ of %@",(long)(100*fraction),done,[NSByteCountFormatter stringFromByteCount:total countStyle:NSByteCountFormatterCountStyleFile]]:[done stringByAppendingString:@" received"];
 NSString *mode=self.backgroundDownload?@"Background  ·  ":@"In app  ·  ";
 [self update:[mode stringByAppendingString:detail] fraction:fraction];
}
- (void)finish:(NSString*)reason {
 if(reason){self.failed=YES;self.message=reason;}
 else [WPJob.all removeObject:self];
 self.cancel=nil;[self changed];
}
@end
