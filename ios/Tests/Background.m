#import "../Source/BackgroundDownloads.h"
#include <assert.h>

// A transport stub exercises Apple delegate ordering without any live requests.
@interface WPTestDownload : NSObject
@property(nonatomic,assign) NSUInteger taskIdentifier;
@property(nonatomic,copy) NSString *taskDescription;
@property(nonatomic,strong) NSURLResponse *response;
@property(nonatomic,assign) BOOL resumed,cancelled;
@end
@implementation WPTestDownload
- (void)resume {self.resumed=YES;}
- (void)cancel {self.cancelled=YES;}
@end
@interface WPTestSession : NSObject
@property(nonatomic,strong) WPTestDownload *latest;
@end
@implementation WPTestSession
- (WPTestDownload*)downloadTaskWithRequest:(NSURLRequest*)r {
 WPTestDownload *task=[WPTestDownload new];task.taskIdentifier=self.latest.taskIdentifier+1;
 self.latest=task;return task;
}
@end
int main(void){
 @autoreleasepool {
  NSFileManager *fm=NSFileManager.defaultManager;
  NSURL *root=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:NSUUID.UUID.UUIDString] isDirectory:YES];
  NSURL *url=[NSURL URLWithString:@"https://p.111477.xyz/file?example=temporary"];
  NSMutableURLRequest *web=[NSMutableURLRequest requestWithURL:url];
  assert(WPFileCandidate(url)&&!WPFileCandidate([NSURL URLWithString:@"https://example.org/test.mp4"]));
  assert(!WPFileCandidate([NSURL URLWithString:@"https://bingeapi.st/download/test"]));
  assert(!WPFileCandidate([NSURL URLWithString:@"https://challenges.cloudflare.com/file/test"]));
  [web setValue:@"example=private" forHTTPHeaderField:@"Cookie"];
  NSHTTPURLResponse *video=[[NSHTTPURLResponse alloc] initWithURL:url statusCode:200 HTTPVersion:@"HTTP/1.1" headerFields:@{@"Content-Type":@"video/mp4",@"Content-Length":@"12"}];
  NSURLRequest *direct=WPBackgroundRequest(web,video);
  assert(direct&&!direct.HTTPShouldHandleCookies&&![direct valueForHTTPHeaderField:@"Cookie"]);
  NSURLRequest *early=WPDirectRequest(web);
  assert([early.URL isEqual:url]&&!early.HTTPShouldHandleCookies&&![early valueForHTTPHeaderField:@"Cookie"]);
  assert(!WPDirectRequest([NSURLRequest requestWithURL:[NSURL URLWithString:@"https://bingeapi.st/download/test"]]));
  assert(!WPDirectRequest([NSURLRequest requestWithURL:[NSURL URLWithString:@"http://127.0.0.1/file"]]));
  assert(!WPDirectRequest([NSURLRequest requestWithURL:[NSURL URLWithString:@"https://111477.xyz.example.org/file"]]));
  assert([WPTransferError([NSError errorWithDomain:NSURLErrorDomain code:NSURLErrorTimedOut userInfo:nil]) containsString:@"timed out"]);
  assert([WPTransferError([NSError errorWithDomain:NSURLErrorDomain code:NSURLErrorCannotConnectToHost userInfo:nil]) containsString:@"connect"]);
  web.HTTPMethod=@"POST";assert(!WPBackgroundRequest(web,video));
  assert(!WPDirectRequest(web));
  web.HTTPMethod=@"GET";[web setValue:@"bytes=0-1" forHTTPHeaderField:@"Range"];
  assert(!WPDirectRequest(web));
  assert(!WPBackgroundRequest(web,video));
  assert(!WPBackgroundRequest(direct,[[NSURLResponse alloc] initWithURL:[NSURL URLWithString:@"https://example.org/file"] MIMEType:@"video/mp4" expectedContentLength:12 textEncodingName:nil]));
  WPTestSession *transport=[WPTestSession new];
  WPBackground *manager=[WPBackground new];manager.root=root;manager.session=(id)transport;
  NSDictionary *item=@{@"path":@"tv/123/1/1",@"scope":@"main",@"title":@"Test",@"label":@"S1 E1"};
  assert(![manager enqueue:direct item:item name:@"test.mp4" file:@"video.mp4" expected:12]);
  assert([manager enqueue:direct item:item name:@"test.mp4" file:@"video.mp4" expected:12]);
  WPTestDownload *task=transport.latest;
  assert(task.resumed);
  WPPending *entry=manager.pending[@1];
  assert(![entry.record.description containsString:@"temporary"]&&![entry.record.description containsString:@"private"]);
  [manager URLSession:nil downloadTask:(id)task didWriteData:6 totalBytesWritten:6 totalBytesExpectedToWrite:12];
  assert(entry.job.fraction==0.5&&[entry.job.message containsString:@"Background"]);
  assert(![entry accepts:video size:11]);
  task.response=video;
  NSURL *temp=[root URLByAppendingPathComponent:@"temporary"];
  assert([[NSMutableData dataWithLength:12] writeToURL:temp atomically:YES]);
  [manager URLSession:nil downloadTask:(id)task didFinishDownloadingToURL:temp];
  [manager URLSession:nil task:(id)task didCompleteWithError:nil];
  assert(entry.completedFile&&entry.delivered&&[entry.job.message containsString:@"Open WatchPath"]);
  [entry.job finish:nil];manager=nil;
  WPBackground *relaunched=[WPBackground new];relaunched.root=root;relaunched.session=(id)transport;
  __block int prepared=0;
  relaunched.prepare=^(WPPending *restored){
   assert([restored.job.item isEqual:item]&&restored.completedFile);
   prepared++;[restored.job finish:nil];
  };
  [relaunched restore];assert(!prepared&&relaunched.pending.count==1);
  [relaunched activate];[relaunched activate];assert(prepared==1&&relaunched.pending.count==0);
  assert(![relaunched enqueue:direct item:item name:@"test.mp4" file:@"video.mp4" expected:12]);
  task=transport.latest;
  task.response=[[NSHTTPURLResponse alloc] initWithURL:url statusCode:403 HTTPVersion:nil headerFields:nil];
  assert([[NSMutableData dataWithLength:12] writeToURL:temp atomically:YES]);
  [relaunched URLSession:nil downloadTask:(id)task didFinishDownloadingToURL:temp];
  assert([WPJob matching:item].failed&&[[WPJob matching:item].message containsString:@"403"]);
  assert(![relaunched enqueue:direct item:item name:@"test.mp4" file:@"video.mp4" expected:12]);
  WPJob *job=[WPJob matching:item];job.cancel();
  assert(transport.latest.cancelled&&!relaunched.pending.count&&![WPJob matching:item]);
  [fm removeItemAtURL:root error:nil];
  puts("Background handoff, lock, relaunch, expiry, cancellation and progress tests passed.");
 }
 return 0;
}
