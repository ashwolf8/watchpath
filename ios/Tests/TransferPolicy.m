#import "../Source/TransferPolicy.h"
#include <assert.h>
int main(void) {
 @autoreleasepool {
  for(NSString *s in @[@"about:blank",@"about:srcdoc",@"https://challenges.cloudflare.com/widget"]){
   NSURL *u=[NSURL URLWithString:s];
   assert(WPTransferFrameURL(u)&&!WPTransferURL(u)&&!WPPickerURL(u)&&!WPImportURL(u));
  }
  for(NSString *s in @[@"https://challenges.cloudflare.com.invalid/",@"about:config",@"file:///tmp/file",@"http://bingeapi.st/download/1",@"https://bingeapi.st:8000/download/1",@"https://bingeapi.st@evil.invalid/download/1",@"https://evil.invalid@bingeapi.st/download/1",@"https://fake111477.xyz/"]){
   NSURL *u=[NSURL URLWithString:s];
   assert(!WPTransferFrameURL(u)&&!WPTransferURL(u)&&!WPPickerURL(u));
  }
  assert(WPPickerURL([NSURL URLWithString:@"https://bingeapi.st/download/test"]));
  assert(!WPPickerURL([NSURL URLWithString:@"https://bingeapi.st/embed/test"]));
  NSURL *video=[NSURL URLWithString:@"https://p.111477.xyz/test.mp4"];
  assert(WPTransferURL(video)&&!WPPickerURL(video)&&!WPImportURL(video));
  for(NSString *ext in @[@"mp4",@"M4V",@"mov"])assert(WPImportURL([NSURL fileURLWithPath:[@"/tmp/test" stringByAppendingPathExtension:ext]]));
  for(NSString *ext in @[@"mkv",@"m3u8",@"mp4.html"])assert(!WPImportURL([NSURL fileURLWithPath:[@"/tmp/test" stringByAppendingPathExtension:ext]]));
  puts("Download navigation and Files import policy tests passed.");
 }
 return 0;
}
