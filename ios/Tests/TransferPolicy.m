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
  for(NSString *ext in @[@"mp4",@"M4V",@"mov",@"MKV"])assert(WPImportURL([NSURL fileURLWithPath:[@"/tmp/test" stringByAppendingPathExtension:ext]]));
  for(NSString *ext in @[@"exe",@"m3u8",@"mp4.html"])assert(!WPImportURL([NSURL fileURLWithPath:[@"/tmp/test" stringByAppendingPathExtension:ext]]));
  NSURL *blank=[NSURL URLWithString:@"about:blank"];
  assert(WPPopupURL(video,blank)&&!WPPopupURL(blank,video));
  assert(!WPPopupURL(video,[NSURL URLWithString:@"https://evil.invalid/movie.mp4"]));
  NSURL *url=[NSURL URLWithString:@"https://p.111477.xyz/file"];
  for(NSString *type in @[@"video/x-matroska",@"application/octet-stream",@"video/mkv"]){
   NSURLResponse *r=[[NSHTTPURLResponse alloc] initWithURL:url statusCode:200 HTTPVersion:@"HTTP/1.1" headerFields:@{@"Content-Type":type}];
   assert(WPMediaResponse(r,@"test.mkv")&&WPMatroska(r,@"test.mkv"));
  }
  for(NSNumber *code in @[@206,@403,@500]){
   NSURLResponse *r=[[NSHTTPURLResponse alloc] initWithURL:url statusCode:code.integerValue HTTPVersion:nil headerFields:@{@"Content-Type":@"video/x-matroska"}];
   assert(!WPMediaResponse(r,@"test.mkv"));
  }
  NSURLResponse *page=[[NSURLResponse alloc] initWithURL:url MIMEType:@"text/html" expectedContentLength:128 textEncodingName:nil];
  assert(!WPMediaResponse(page,@"test.mkv"));
  assert(WPSpaceAvailable(@14000000000LL,6730000000LL,YES));
  assert(!WPSpaceAvailable(@8000000000LL,6730000000LL,YES));
  assert(WPSpaceAvailable(@8000000000LL,6730000000LL,NO));
  NSDictionary *item=@{@"scope":@"main",@"path":@"tv/123/1/1"};
  __block BOOL stopped=NO;
  WPJob *one=[WPJob start:item cancel:^{stopped=YES;}];
  assert(one&&![WPJob start:item cancel:nil]);
  [one bytes:3365000000LL total:6730000000LL];
  assert(one.fraction==0.5&&[one.message containsString:@"50%"]);
  assert([WPJob forScope:@"main"].count==1&&[WPJob forScope:@"other"].count==0);
  [one bytes:1024 total:-1];assert(one.fraction<0);
  one.cancel();assert(stopped);
  [one finish:@"Interrupted"];assert(one.failed&&!one.cancel);
  WPJob *replacement=[WPJob start:item cancel:nil];
  assert(replacement&&[WPJob forScope:@"main"].count==1);
  [replacement finish:nil];assert(![WPJob matching:item]);
  puts("Large MKV, popup, storage, transfer progress, retry and profile tests passed.");
  puts("Download navigation and Files import policy tests passed.");
 }
 return 0;
}
