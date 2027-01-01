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
// The verification widget uses local documents as subframes only.
static BOOL WPTransferFrameURL(NSURL *u){
 return WPTransferURL(u)||[u.absoluteString isEqual:@"about:blank"]||[u.absoluteString isEqual:@"about:srcdoc"]||
  (WPHTTPS(u)&&[u.host isEqual:@"challenges.cloudflare.com"]);
}
static BOOL WPImportURL(NSURL *u){
 return u.isFileURL&&[@[@"mp4",@"mov",@"m4v"] containsObject:u.pathExtension.lowercaseString];
}
