#import "../Source/BackgroundDownloads.h"
#include <assert.h>

// Run the production download delegate against the local test server.
// macOS command-line tools use an ephemeral session instead of the iOS daemon.
int main(int argc, const char **argv){
 @autoreleasepool {
  assert(argc==2);
  NSURL *base=[NSURL URLWithString:[NSString stringWithUTF8String:argv[1]]];
  WPBackground *manager=[WPBackground new];
  manager.root=[NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:NSUUID.UUID.UUIDString] isDirectory:YES];
  manager.session=[NSURLSession sessionWithConfiguration:NSURLSessionConfiguration.ephemeralSessionConfiguration delegate:manager delegateQueue:NSOperationQueue.mainQueue];
  NSDictionary *item=@{@"scope":@"test",@"path":@"tv/1/1/1"};
  __block BOOL saved=NO;
  manager.prepare=^(WPPending *entry){
   NSData *data=[NSData dataWithContentsOfURL:entry.completedFile];
   assert(data.length==1048576);
   const unsigned char *bytes=data.bytes;
   for(NSUInteger i=0;i<data.length;i++)assert(bytes[i]==(i%256));
   saved=YES;
   [entry.job finish:nil];
  };
  [manager activate];
  for(NSString *path in @[@"once",@"missing"]){
   NSURLRequest *file=WPDirectRequest([NSURLRequest requestWithURL:[base URLByAppendingPathComponent:path]]);
   assert(file);
   assert(![manager enqueue:file item:item name:@"video.mp4" file:@"video.mp4" expected:-1]);
   NSDate *until=[NSDate dateWithTimeIntervalSinceNow:12];
   while(manager.pending.count&&until.timeIntervalSinceNow>0)
    [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.05]];
   assert(!manager.pending.count);
   WPJob *job=[WPJob matching:item];
   if([path isEqual:@"once"]){
    assert(saved&&!job);
   }else{
    assert(job.failed&&[job.message containsString:@"404"]);
    [job finish:nil];
   }
  }
  // Simulate the wait threshold after an activation callback with zero bytes.
  saved=NO;
  NSURLRequest *stalled=WPDirectRequest([NSURLRequest requestWithURL:[base URLByAppendingPathComponent:@"stall"]]);
  assert(![manager enqueue:stalled item:item name:@"video.mp4" file:@"video.mp4" expected:-1]);
  [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.5]];
  [manager activate];
  [manager offerRetry:manager.pending.allValues.firstObject];
  WPJob *waiting=[WPJob matching:item];
  assert(waiting.retryInApp);
  void (^retry)(void)=waiting.retryInApp;
  retry();
  assert(!manager.pending.count&&manager.retryManager.pending.count==1);
  NSDate *deadline=[NSDate dateWithTimeIntervalSinceNow:8];
  while(!saved&&deadline.timeIntervalSinceNow>0)
   [NSRunLoop.currentRunLoop runUntilDate:[NSDate dateWithTimeIntervalSinceNow:0.05]];
  assert(saved&&![WPJob matching:item]);
  [manager.retryManager.session invalidateAndCancel];
  [manager.session invalidateAndCancel];
  [NSFileManager.defaultManager removeItemAtURL:manager.root error:nil];
  puts("Native download of 1048576 bytes matched byte for byte.");
  puts("Stalled transfer cancelled and retried in the foreground with matching bytes.");
 }
 return 0;
}
