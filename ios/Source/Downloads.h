#import <AVKit/AVKit.h>
#import <AVFoundation/AVFoundation.h>
#import <LocalAuthentication/LocalAuthentication.h>
#import <UniformTypeIdentifiers/UniformTypeIdentifiers.h>

// The download web view has no account bridge. The library saves no provider URLs.
static NSURL *WPFolder(void) {
 NSFileManager *fm=NSFileManager.defaultManager;
 NSURL *dir=[[[fm URLsForDirectory:NSApplicationSupportDirectory inDomains:NSUserDomainMask] firstObject] URLByAppendingPathComponent:@"Offline" isDirectory:YES];
 if(![fm createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication} error:nil])return nil;
 [dir setResourceValue:@YES forKey:NSURLIsExcludedFromBackupKey error:nil];
 return dir;
}
static NSURL *WPFile(NSURL *dir,NSString *name){return [dir URLByAppendingPathComponent:name];}
// WebKit downloads and Files imports are temporary. System transfers use a
// separate queue in Application Support that survives a background relaunch.
static NSURL *WPStaging(void){
 return [NSURL fileURLWithPath:[NSTemporaryDirectory() stringByAppendingPathComponent:@"WatchPathTransfers"] isDirectory:YES];
}
static void WPClearInterruptedTransfers(void){
 [NSFileManager.defaultManager removeItemAtURL:WPStaging() error:nil];
}
static NSString *WPBytes(long long n){return [NSByteCountFormatter stringFromByteCount:n countStyle:NSByteCountFormatterCountStyleFile];}
static void WPAlert(UIViewController *vc,NSString *title,NSString *why){
 UIAlertController *a=[UIAlertController alertControllerWithTitle:title message:why preferredStyle:UIAlertControllerStyleAlert];
 [a addAction:[UIAlertAction actionWithTitle:@"OK" style:UIAlertActionStyleDefault handler:nil]];
 [vc presentViewController:a animated:YES completion:nil];
}
#import "BackgroundDownloads.h"
extern int WPRemux(const char *,const char *,int (^)(double));
@interface WPDownloadTap : NSObject <WKScriptMessageHandler>
@property(nonatomic,copy) void (^onTap)(id);
@end
@implementation WPDownloadTap
- (void)userContentController:(WKUserContentController*)c didReceiveScriptMessage:(WKScriptMessage*)m {
 WKSecurityOrigin *origin=m.frameInfo.securityOrigin;
 if(![origin.protocol isEqual:@"https"]||(origin.port&&origin.port!=443))return;
 if(![origin.host isEqual:@"bingeapi.st"]&&![origin.host isEqual:@"111477.xyz"]&&![origin.host hasSuffix:@".111477.xyz"])return;
 if(self.onTap)self.onTap(m.body);
}
@end
@interface WPTransfer : UIViewController <WKUIDelegate,WKNavigationDelegate,WKDownloadDelegate,UIDocumentPickerDelegate>
@property(nonatomic,copy) NSDictionary *item;
@property(nonatomic,strong) NSURLRequest *initial;
@property(nonatomic,copy) void (^showDownloads)(void);
+ (void)prepareBackgroundFile:(WPPending*)entry;
@end
@implementation WPTransfer {
 WKWebView *web,*popup;
 WPJob *job;
 NSProgress *conversion;
 NSUInteger attempt,fileRequest;
 BOOL minimized,systemTransfer,choosingTransfer;
 WKDownload *active;
 NSURL *dir,*file;
 UILabel *status;
 UIProgressView *bar;
 UIStackView *options,*confirm;
 UIButton *retryFile;
 NSURL *candidate;
 NSTimeInterval fileWindow;
 NSTimer *timer;
 BOOL checking,closed,handedOff;
 long long expected;
 NSString *filename;
}
+ (void)prepareBackgroundFile:(WPPending*)entry {
 // Reuse the normal validation and library commit path without opening a web
 // page. The job owns the processor until it finishes or is cancelled.
 WPTransfer *processor=[WPTransfer new];
 processor.item=entry.job.item;
 processor->job=entry.job;
 processor->dir=entry.folder;
 processor->file=entry.completedFile;
 processor->filename=entry.record[@"name"];
 processor->expected=[entry.record[@"expected"] longLongValue];
 processor->minimized=YES;processor->checking=YES;processor->systemTransfer=YES;
 entry.job.cancel=^{[processor cancelTransfer];};
 // Only a fully downloaded source is durable. Restart an interrupted remux.
 if([processor->file.pathExtension isEqual:@"mkv"])
  [NSFileManager.defaultManager removeItemAtURL:WPFile(entry.folder,@"video.mp4") error:nil];
 [processor validateVideo];
}
- (void)viewDidLoad {
 [super viewDidLoad];
 self.title=[@"Download · " stringByAppendingString:[NSBundle.mainBundle objectForInfoDictionaryKey:@"CFBundleShortVersionString"]];
 self.view.backgroundColor=rgb(0x090b10);
 self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemClose target:self action:@selector(close)];
 self.navigationItem.rightBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Restart" style:UIBarButtonItemStylePlain target:self action:@selector(retry)];
 WKWebViewConfiguration *config=[WKWebViewConfiguration new];
 // Keep Turnstile's normal browser state between visits, isolated on iOS 17+.
 if(@available(iOS 17.0,*)){
  config.websiteDataStore=[WKWebsiteDataStore dataStoreForIdentifier:[[NSUUID alloc] initWithUUIDString:@"67DB7B54-9382-450E-BA4A-3598BCAB2A88"]];
 }else config.websiteDataStore=WKWebsiteDataStore.defaultDataStore;
 config.defaultWebpagePreferences.allowsContentJavaScript=YES;
 WPDownloadTap *tap=[WPDownloadTap new];
 __weak WPTransfer *weak=self;
 tap.onTap=^(id value){[weak fileEvent:value];};
 WKContentWorld *world=WKContentWorld.defaultClientWorld;
 [config.userContentController addScriptMessageHandler:tap contentWorld:world name:@"fileTap"];
 NSString *notice=[NSString stringWithContentsOfURL:[NSBundle.mainBundle URLForResource:@"FilePicker" withExtension:@"js"] encoding:NSUTF8StringEncoding error:nil];
 [config.userContentController addUserScript:[[WKUserScript alloc] initWithSource:notice injectionTime:WKUserScriptInjectionTimeAtDocumentStart forMainFrameOnly:NO inContentWorld:world]];
 web=[[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
 web.navigationDelegate=self;web.UIDelegate=self;
 status=[UILabel new];status.numberOfLines=0;status.textColor=rgb(0xd8ddea);status.font=[UIFont systemFontOfSize:14 weight:UIFontWeightMedium];
 bar=[UIProgressView new];bar.progressTintColor=rgb(0xc1fa65);
 UIButton *browser=[self option:@"Open in Browser" action:@selector(openBrowser)];
 UIButton *files=[self option:@"Import from Files" action:@selector(importVideo)];
 retryFile=[self option:@"Retry File" action:@selector(requestFile)];
 retryFile.hidden=YES;
 options=[[UIStackView alloc] initWithArrangedSubviews:@[browser,files,retryFile]];
 options.spacing=8;options.distribution=UIStackViewDistributionFillEqually;
 confirm=[[UIStackView alloc] initWithArrangedSubviews:@[[self option:@"Cancel" action:@selector(cancelImport)],[self option:@"Save to Downloads" action:@selector(validateVideo)]]];
 confirm.spacing=8;confirm.distribution=UIStackViewDistributionFillEqually;confirm.hidden=YES;
 for(UIView *v in @[web,bar,status,options,confirm]){v.translatesAutoresizingMaskIntoConstraints=NO;[self.view addSubview:v];}
 UILayoutGuide *s=self.view.safeAreaLayoutGuide;
 [NSLayoutConstraint activateConstraints:@[
  [status.topAnchor constraintEqualToAnchor:s.topAnchor constant:8],[status.leadingAnchor constraintEqualToAnchor:s.leadingAnchor constant:16],[status.trailingAnchor constraintEqualToAnchor:s.trailingAnchor constant:-16],
  [options.topAnchor constraintEqualToAnchor:status.bottomAnchor constant:8],[options.leadingAnchor constraintEqualToAnchor:s.leadingAnchor constant:12],[options.trailingAnchor constraintEqualToAnchor:s.trailingAnchor constant:-12],[options.heightAnchor constraintEqualToConstant:44],
  [confirm.topAnchor constraintEqualToAnchor:options.topAnchor],[confirm.bottomAnchor constraintEqualToAnchor:options.bottomAnchor],[confirm.leadingAnchor constraintEqualToAnchor:options.leadingAnchor],[confirm.trailingAnchor constraintEqualToAnchor:options.trailingAnchor],
  [bar.topAnchor constraintEqualToAnchor:options.bottomAnchor constant:8],[bar.leadingAnchor constraintEqualToAnchor:s.leadingAnchor],[bar.trailingAnchor constraintEqualToAnchor:s.trailingAnchor],
  [web.topAnchor constraintEqualToAnchor:bar.bottomAnchor constant:4],[web.leadingAnchor constraintEqualToAnchor:s.leadingAnchor],[web.trailingAnchor constraintEqualToAnchor:s.trailingAnchor],[web.bottomAnchor constraintEqualToAnchor:s.bottomAnchor]]];
 [self retry];
}
- (UIButton*)option:(NSString*)title action:(SEL)action {
 UIButton *button=[UIButton buttonWithType:UIButtonTypeSystem];
 button.backgroundColor=rgb(0x202735);button.layer.cornerRadius=12;
 button.titleLabel.font=[UIFont systemFontOfSize:15 weight:UIFontWeightSemibold];
 button.titleLabel.adjustsFontSizeToFitWidth=YES;
 [button setTitle:title forState:UIControlStateNormal];[button addTarget:self action:action forControlEvents:UIControlEventTouchUpInside];
 return button;
}
- (void)openBrowser {
 if(closed||active||checking||!WPPickerURL(self.initial.URL))return;
 handedOff=YES;attempt++;[self clearPopup];[web stopLoading];web.hidden=YES;
 status.text=[NSString stringWithFormat:@"%@ · %@\nFinish the check in your browser, save the video, then import it from Files.",self.item[@"title"],self.item[@"label"]];
 [UIApplication.sharedApplication openURL:self.initial.URL options:@{} completionHandler:^(BOOL ok){
  if(!ok&&!self->closed)WPAlert(self,@"Couldn’t open browser",@"Tap Restart to try again here.");
 }];
}
- (void)importVideo {
 if(closed||active||checking||self.presentedViewController)return;
 handedOff=YES;attempt++;[self clearPopup];[web stopLoading];web.hidden=YES;
 UIDocumentPickerViewController *picker=[[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypeMPEG4Movie,UTTypeQuickTimeMovie,[UTType typeWithFilenameExtension:@"m4v"]?:UTTypeMovie,[UTType typeWithFilenameExtension:@"mkv"]?:UTTypeMovie] asCopy:NO];
 picker.delegate=self;
 [self presentViewController:picker animated:YES completion:nil];
}
- (void)retry {
 if(active||checking)return;
 candidate=nil;fileWindow=0;retryFile.hidden=YES;fileRequest++;
 self.navigationItem.title=self.title;
 attempt++;[self clearPopup];[self resetButtons];
 status.text=[NSString stringWithFormat:@"%@ · %@\nChoose MP4 or MKV and tap Download. Tap Save when WatchPath receives the file.",self.item[@"title"],self.item[@"label"]];
 handedOff=NO;web.hidden=NO;bar.progress=0;[web loadRequest:self.initial];
}
- (void)resetButtons {
 for(UIView *v in confirm.arrangedSubviews)[v removeFromSuperview];
 [confirm addArrangedSubview:[self option:@"Cancel" action:@selector(cancelImport)]];
 [confirm addArrangedSubview:[self option:@"Save to Downloads" action:@selector(validateVideo)]];
 self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemClose target:self action:@selector(close)];
 self.navigationItem.rightBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Restart" style:UIBarButtonItemStylePlain target:self action:@selector(retry)];
}
- (void)fileEvent:(id)value {
 if(active||checking||closed||handedOff||choosingTransfer)return;
 if([value isEqual:@YES]){
  candidate=nil;retryFile.hidden=YES;
  [self waitingForFile];
 }else if([value isKindOfClass:NSString.class]&&[value length]<=16384&&fileWindow>NSProcessInfo.processInfo.systemUptime){
  [self rememberFile:[NSURL URLWithString:value]];
 }
}
- (void)rememberFile:(NSURL*)url {
 if(!WPFileCandidate(url)||active||checking||closed||handedOff)return;
 candidate=url;retryFile.hidden=NO;
 status.text=@"File link received. If Save doesn’t appear, tap Retry File.";
}
- (void)requestFile {
 if(!candidate)return;
 [self offerDirectDownload:WPDirectRequest([NSURLRequest requestWithURL:candidate])];
}
- (void)queueRequest:(NSURLRequest*)request name:(NSString*)name file:(NSString*)target size:(long long)size {
 NSString *problem=[WPBackground.shared enqueue:request item:self.item name:name file:target expected:size];
 if(problem){[self fail:problem];return;}
 handedOff=YES;
 [self discard];[self clearPopup];[web stopLoading];
 [self viewDownloads];
}
- (void)offerDirectDownload:(NSURLRequest*)direct {
 if(!direct||active||checking||closed||handedOff||choosingTransfer||self.presentedViewController)return;
 choosingTransfer=YES;attempt++;fileRequest++;
 self.navigationItem.title=self.title;
 [self rememberFile:direct.URL];
 status.text=@"Choose Save in Background to start the transfer in Downloads.";
 NSString *message=[NSString stringWithFormat:@"%@ · %@\n%@\n\nSave the file you selected? The server may only report its size after the download begins. MKV needs about twice its size to prepare. Only save videos you can download.",self.item[@"title"],self.item[@"label"],direct.URL.host];
 UIAlertController *ask=[UIAlertController alertControllerWithTitle:@"Save for offline playback?" message:message preferredStyle:UIAlertControllerStyleAlert];
 UIAlertAction *save=[UIAlertAction actionWithTitle:@"Save in Background" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
  self->choosingTransfer=NO;
  if(self->closed||self->handedOff)return;
  // The request can be single-use. Don't preflight it or send it to WebKit first.
  NSString *ext=direct.URL.pathExtension.lowercaseString;
  NSString *target=[ext isEqual:@"mkv"]?@"source.mkv":[ext isEqual:@"mov"]?@"video.mov":@"video.mp4";
  [self queueRequest:direct name:target file:target size:-1];
 }];
 [ask addAction:save];ask.preferredAction=save;
 [ask addAction:[UIAlertAction actionWithTitle:@"Use File Page" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
  self->choosingTransfer=NO;
  if(!self->closed&&!self->handedOff)[self requestWebFile:direct.URL];
 }]];
 [ask addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){
  self->choosingTransfer=NO;[self blocked:@"No transfer started. Choose a file or tap Retry File."];
 }]];
 [self presentViewController:ask animated:YES completion:nil];
}
- (void)requestWebFile:(NSURL*)link {
 [self waitingForFile];
 NSUInteger ticket=++fileRequest;
 status.text=@"Opening the file directly in WatchPath…";
 [web startDownloadUsingRequest:[NSURLRequest requestWithURL:link] completionHandler:^(WKDownload *download){
  if(download&&download==self->active)return;
  if(ticket!=self->fileRequest||self->closed||self->active||self->checking||self->handedOff){[download cancel:nil];return;}
  if(!download){[self blocked:@"This link didn’t open. Choose the file again."];return;}
  [self accept:download];
 }];
}
- (void)waitingForFile {
 if(active||checking||closed||handedOff)return;
 fileWindow=NSProcessInfo.processInfo.systemUptime+15;
 NSUInteger ticket=++attempt;
 status.text=@"Download tapped · Waiting for the file server…";
 self.navigationItem.title=@"Requesting file…";
 __weak WPTransfer *weak=self;
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,15*NSEC_PER_SEC),dispatch_get_main_queue(),^{
  WPTransfer *t=weak;
  if(!t||t->attempt!=ticket||t->active||t->checking||t->closed||t->handedOff)return;
  [t blocked:t->candidate?@"The file didn’t start. Tap Retry File to open it directly.":@"No file link received. Try another quality or use Open in Browser, then Import from Files."];
 });
}
- (void)clearPopup {
 popup.navigationDelegate=nil;popup.UIDelegate=nil;[popup stopLoading];[popup removeFromSuperview];popup=nil;
}
- (void)blocked:(NSString*)message {
 if(closed||handedOff||active||checking)return;
 attempt++;self.navigationItem.title=self.title;status.text=message;
}
- (void)cancelTransfer {
 closed=YES;[active cancel:nil];[self discard];[self clearPopup];[web stopLoading];
 WPJob *current=job;job=nil;[current finish:nil];
 if(!minimized)[self dismissViewControllerAnimated:YES completion:nil];
}
- (void)minimize {
 if(!job||minimized)return;
 minimized=YES;
 [self dismissViewControllerAnimated:YES completion:nil];
}
- (void)viewDownloads {
 if(minimized)return;
 minimized=YES;
 UIViewController *presenter=self.navigationController.presentingViewController?:self;
 [presenter dismissViewControllerAnimated:YES completion:self.showDownloads];
}
- (void)discard {
 [conversion cancel];conversion=nil;
 [timer invalidate];timer=nil;
 if(dir)[NSFileManager.defaultManager removeItemAtURL:dir error:nil];
 dir=nil;file=nil;active=nil;checking=NO;web.userInteractionEnabled=YES;options.userInteractionEnabled=YES;options.alpha=1;
 confirm.hidden=YES;options.hidden=NO;
 self.navigationItem.rightBarButtonItem.enabled=YES;
}
- (void)close {
 if(active||checking){
  UIAlertController *a=[UIAlertController alertControllerWithTitle:@"Cancel this download?" message:@"The partial file will be removed." preferredStyle:UIAlertControllerStyleAlert];
  [a addAction:[UIAlertAction actionWithTitle:@"Keep downloading" style:UIAlertActionStyleCancel handler:nil]];
  [a addAction:[UIAlertAction actionWithTitle:@"Cancel download" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *act){
   [self cancelTransfer];
  }]];
  [self presentViewController:a animated:YES completion:nil];return;
 }
 closed=YES;[web stopLoading];[self dismissViewControllerAnimated:YES completion:nil];
}
- (void)fail:(NSString*)reason {
 attempt++;
 if(!systemTransfer)self.navigationItem.title=self.title;
 [self discard];status.text=reason;bar.progress=0;
 if(!systemTransfer)[self resetButtons];
 WPJob *current=job;job=nil;[current finish:reason];
}
- (void)tick {
 NSProgress *p=active.progress;
 [job bytes:p.completedUnitCount total:p.totalUnitCount>0?p.totalUnitCount:expected];
 bar.progress=MAX(0.,job.fraction);
 status.text=[NSString stringWithFormat:@"%@ · %@\nDownloading  %@\nYou can browse WatchPath. Keep the app open.",self.item[@"title"],self.item[@"label"],job.message];
}
- (void)webView:(WKWebView*)w decidePolicyForNavigationAction:(WKNavigationAction*)a decisionHandler:(void (^)(WKNavigationActionPolicy))answer {
 NSURL *u=a.request.URL;
 if(closed||active||checking||handedOff||choosingTransfer){answer(WKNavigationActionPolicyCancel);return;}
 NSURLRequest *direct=WPDirectRequest(a.request);
 if(direct&&
    (a.shouldPerformDownload||fileWindow>NSProcessInfo.processInfo.systemUptime||a.navigationType==WKNavigationTypeLinkActivated)){
  [self rememberFile:u];
  answer(WKNavigationActionPolicyCancel);
  [self offerDirectDownload:direct];return;
 }
 if(a.shouldPerformDownload&&WPTransferURL(u)){
  [self waitingForFile];answer(WKNavigationActionPolicyDownload);return;
 }
 if(!a.targetFrame&&WPPopupURL(w.URL,u)){
  [self waitingForFile];answer(WKNavigationActionPolicyAllow);return;
 }
 if(w==popup&&[u.absoluteString isEqual:@"about:blank"]){answer(WKNavigationActionPolicyAllow);return;}
 if(a.targetFrame&&!a.targetFrame.mainFrame){
  BOOL ok=WPTransferFrameURL(u);
  if(!ok&&(a.shouldPerformDownload||fileWindow>NSProcessInfo.processInfo.systemUptime))[self blocked:@"This file server isn’t supported. Open in Browser and import the video from Files."];
  answer(ok?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);return;
 }
 if(!WPTransferURL(u)){
  [self blocked:@"This link isn’t supported in WatchPath. Try another MP4 or use Open in Browser, then Import from Files."];
  answer(WKNavigationActionPolicyCancel);return;
 }
 if(a.navigationType==WKNavigationTypeLinkActivated||a.navigationType==WKNavigationTypeFormSubmitted)[self waitingForFile];
 answer(WKNavigationActionPolicyAllow);
}
- (WKWebView*)webView:(WKWebView*)w createWebViewWithConfiguration:(WKWebViewConfiguration*)config forNavigationAction:(WKNavigationAction*)action windowFeatures:(WKWindowFeatures*)features {
 if(closed||handedOff||active||checking)return nil;
 if(!WPPopupURL(w.URL,action.request.URL)){
  [self blocked:@"This file link can’t open here. Use Open in Browser, then Import from Files."];return nil;
 }
 // Give window.open a real target. Some hosts start with about:blank and
 // navigate the child after verification, or submit a form with a POST body.
 if(w==popup&&WPTransferURL(action.request.URL)){[popup loadRequest:action.request];return nil;}
 if(w!=web){[self blocked:@"Try Open in Browser to finish this download."];return nil;}
 [self clearPopup];
 popup=[[WKWebView alloc] initWithFrame:web.frame configuration:config];
 popup.navigationDelegate=self;popup.UIDelegate=self;popup.hidden=YES;
 [self.view insertSubview:popup aboveSubview:web];
 return popup;
}
- (void)viewDidLayoutSubviews {
 [super viewDidLayoutSubviews];popup.frame=web.frame;
}
- (void)webViewDidClose:(WKWebView*)w {
 if(w==popup&&!active)[self clearPopup];
}
- (void)webView:(WKWebView*)w didCommitNavigation:(WKNavigation*)n {
 if(w==popup&&WPTransferURL(w.URL))popup.hidden=NO;
}
- (void)webView:(WKWebView*)w didFailNavigation:(WKNavigation*)n withError:(NSError*)error {
 if(error.code!=NSURLErrorCancelled&&![error.domain isEqual:@"WebKitErrorDomain"])[self blocked:@"The file server didn’t respond. Tap Restart or open in your browser."];
}
- (void)webViewWebContentProcessDidTerminate:(WKWebView*)w {
 [self blocked:@"The file page stopped responding. Tap Restart to reconnect."];
}
- (void)webView:(WKWebView*)w decidePolicyForNavigationResponse:(WKNavigationResponse*)r decisionHandler:(void (^)(WKNavigationResponsePolicy))answer {
 NSURLResponse *res=r.response;
 if(closed||handedOff||choosingTransfer){answer(WKNavigationResponsePolicyCancel);return;}
 if(!active&&!checking&&WPMediaResponse(res,res.suggestedFilename)){answer(WKNavigationResponsePolicyDownload);return;}
 if(r.isForMainFrame&&![res.URL.absoluteString isEqual:@"about:blank"]&&!WPTransferURL(res.URL)){
  [self blocked:@"This file changed servers. Open in Browser and import the saved video."];answer(WKNavigationResponsePolicyCancel);return;
 }
 if(!r.canShowMIMEType||[res.MIMEType hasPrefix:@"video/"]){
  [self blocked:@"This file can’t be saved directly. Choose an MP4 or open in your browser."];
  answer(WKNavigationResponsePolicyCancel);return;
 }
 answer(WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView*)w didFailProvisionalNavigation:(WKNavigation*)n withError:(NSError*)error {
 [self webView:w didFailNavigation:n withError:error];
}
- (void)accept:(WKDownload*)d {
 if(d==active)return;
 if(active||checking||closed||handedOff||choosingTransfer||self.presentedViewController){[d cancel:nil];return;}
 fileRequest++;self.navigationItem.title=self.title;
 active=d;d.delegate=self;self.navigationItem.rightBarButtonItem.enabled=NO;options.userInteractionEnabled=NO;options.alpha=.45;
 status.text=@"Checking the file and available storage…";
 NSUInteger ticket=++attempt;
 __weak WPTransfer *weak=self;
 dispatch_after(dispatch_time(DISPATCH_TIME_NOW,30*NSEC_PER_SEC),dispatch_get_main_queue(),^{
  WPTransfer *t=weak;
  if(!t||ticket!=t->attempt||!t->active||t->closed)return;
  WKDownload *stalled=t->active;
  NSURLRequest *retry=WPDirectRequest(stalled.originalRequest);
  t->active=nil;[stalled cancel:nil];
  [t fail:@"The file page timed out. Choose another server or quality."];
  if(retry)[t offerDirectDownload:retry];
 });
}
- (void)webView:(WKWebView*)w navigationResponse:(WKNavigationResponse*)r didBecomeDownload:(WKDownload*)d {[self accept:d];}
- (void)webView:(WKWebView*)w navigationAction:(WKNavigationAction*)a didBecomeDownload:(WKDownload*)d {[self accept:d];}
- (void)download:(WKDownload*)d willPerformHTTPRedirection:(NSHTTPURLResponse*)r newRequest:(NSURLRequest*)req decisionHandler:(void (^)(WKDownloadRedirectPolicy))answer {
 answer(WPTransferURL(req.URL)?WKDownloadRedirectPolicyAllow:WKDownloadRedirectPolicyCancel);
}
- (void)download:(WKDownload*)d decideDestinationUsingResponse:(NSURLResponse*)r suggestedFilename:(NSString*)name completionHandler:(void (^)(NSURL*))answer {
 if(d!=active){answer(nil);return;}
 attempt++;
 if(!WPMediaResponse(r,name)){
  NSInteger code=[r isKindOfClass:NSHTTPURLResponse.class]?[(NSHTTPURLResponse*)r statusCode]:0;
  answer(nil);[self fail:code>=400?[NSString stringWithFormat:@"File server returned %ld. Restart and choose a fresh link.",(long)code]:@"The server returned a page instead of a video. Try another file or Open in Browser."];return;
 }
 expected=r.expectedContentLength;
 NSURL *root=WPFolder();
 NSNumber *free=nil;
 [root getResourceValue:&free forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
 BOOL mkv=WPMatroska(r,name);
 if(!root||!WPSpaceAvailable(free,expected,mkv)){
  answer(nil);[self fail:mkv?@"Not enough space. MKV needs about twice its size while preparing. Choose a smaller file or free up storage.":@"There isn’t enough storage. Choose a smaller file or free up storage."];return;
 }
 dir=[WPStaging() URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
 if(![NSFileManager.defaultManager createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication} error:nil]){
  answer(nil);[self fail:@"Can’t open local storage."];return;
 }
 filename=name.lastPathComponent;
 file=WPFile(dir,mkv?@"source.mkv":[r.MIMEType isEqual:@"video/quicktime"]?@"video.mov":@"video.mp4");
 NSURLRequest *direct=WPBackgroundRequest(d.originalRequest,r);
 NSString *info=[NSString stringWithFormat:@"%@ · %@\n\n%@\n%@\n\nCheck that the file matches this episode. Only save videos you can download.",self.item[@"title"],self.item[@"label"],filename,expected>0?WPBytes(expected):@"Size unknown"];
 info=[info stringByAppendingString:direct?@"\n\nBackground downloads can continue while locked. Reopen WatchPath to finish. If the link expires, try Save in App.":@"\n\nThis link requires the file page. Keep WatchPath open."];
 if(mkv)info=[info stringByAppendingString:@"\n\nMKV needs about twice its size while preparing. Supported video and audio are copied without re-encoding. Import subtitles separately."];
 UIAlertController *ask=[UIAlertController alertControllerWithTitle:@"Save for offline playback?" message:info preferredStyle:UIAlertControllerStyleAlert];
 status.text=@"File ready. Tap Save to start downloading.";
 [ask addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){answer(nil);[self fail:@"Download cancelled."];}]];
 if(direct){
  UIAlertAction *background=[UIAlertAction actionWithTitle:@"Save in Background" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
   if(self->active!=d){answer(nil);return;}
   self->active=nil;
   answer(nil);
   [self queueRequest:direct name:self->filename?:@"Video" file:self->file.lastPathComponent size:self->expected];
  }];
  [ask addAction:background];ask.preferredAction=background;
 }
 [ask addAction:[UIAlertAction actionWithTitle:@"Save in App" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
  if(self->active!=d){answer(nil);return;}
  // Keep the transfer and its WebKit context alive when the sheet is hidden.
  self->job=[WPJob start:self.item cancel:^{[self cancelTransfer];}];
  if(!self->job){answer(nil);[self fail:@"This video is already downloading. Check Downloads for progress."];return;}
  self->web.hidden=YES;self->popup.hidden=YES;self->options.hidden=YES;
  self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Hide" style:UIBarButtonItemStylePlain target:self action:@selector(minimize)];
  self.navigationItem.rightBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Cancel" style:UIBarButtonItemStylePlain target:self action:@selector(close)];
  self->confirm.hidden=NO;
  [self->confirm.arrangedSubviews.firstObject removeFromSuperview];[self->confirm.arrangedSubviews.lastObject removeFromSuperview];
  [self->confirm addArrangedSubview:[self option:@"View Downloads" action:@selector(viewDownloads)]];
  [self->confirm addArrangedSubview:[self option:@"Keep Browsing" action:@selector(minimize)]];
  self->timer=[NSTimer scheduledTimerWithTimeInterval:0.5 target:self selector:@selector(tick) userInfo:nil repeats:YES];
  [self tick];answer(self->file);
 }]];
 [self presentViewController:ask animated:YES completion:nil];
}
- (void)download:(WKDownload*)d didFailWithError:(NSError*)err resumeData:(NSData*)data {
 if(d==active)[self fail:WPTransferError(err)];
}
- (void)cancelImport {[self fail:@"Import cancelled. The original is still in Files."];}
- (void)documentPickerWasCancelled:(UIDocumentPickerViewController*)picker {
 status.text=@"No file selected. Import the saved video or tap Restart to try the download here.";
}
- (void)documentPicker:(UIDocumentPickerViewController*)controller didPickDocumentsAtURLs:(NSArray<NSURL*>*)urls {
 NSURL *url=urls.firstObject;
 if(closed||checking||active)return;
 if(!WPImportURL(url)){[self fail:@"Select an MP4, MKV, M4V or MOV from Files."];return;}
 checking=YES;web.userInteractionEnabled=NO;options.userInteractionEnabled=NO;options.alpha=.45;
 self.navigationItem.rightBarButtonItem.enabled=NO;
 filename=url.lastPathComponent;
 dir=[WPStaging() URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
 BOOL mkv=[url.pathExtension.lowercaseString isEqual:@"mkv"];
 file=WPFile(dir,mkv?@"source.mkv":[url.pathExtension.lowercaseString isEqual:@"mov"]?@"video.mov":@"video.mp4");
 NSURL *destination=file,*folder=dir;
 status.text=@"Importing from Files… Keep WatchPath open.";
 bar.progress=0;
 dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
  BOOL scoped=[url startAccessingSecurityScopedResource];
  NSFileCoordinator *coordinator=[[NSFileCoordinator alloc] initWithFilePresenter:nil];
  __block long long length=0;
  __block NSString *problem=@"Couldn’t read this file. Finish downloading it in Files, then try again.";
  [coordinator coordinateReadingItemAtURL:url options:0 error:nil byAccessor:^(NSURL *source){
   NSNumber *regular=nil,*size=nil,*space=nil,*symbolic=nil;
   [source getResourceValue:&regular forKey:NSURLIsRegularFileKey error:nil];
   [source getResourceValue:&symbolic forKey:NSURLIsSymbolicLinkKey error:nil];
   [source getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
   if(!regular.boolValue||symbolic.boolValue||size.longLongValue<=0)return;
   length=size.longLongValue;
   [WPFolder() getResourceValue:&space forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
   if(!WPSpaceAvailable(space,length,mkv)){problem=@"Not enough storage for an offline copy. MKV needs twice the file size while preparing.";return;}
   NSFileManager *fm=NSFileManager.defaultManager;
   if([fm createDirectoryAtURL:folder withIntermediateDirectories:YES attributes:@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication} error:nil]&&
      [fm copyItemAtURL:source toURL:destination error:nil])problem=nil;
  }];
  if(scoped)[url stopAccessingSecurityScopedResource];
  dispatch_async(dispatch_get_main_queue(),^{
   if(self->closed||self->file!=destination){[NSFileManager.defaultManager removeItemAtURL:folder error:nil];return;}
   if(problem){[self fail:problem];return;}
   self->expected=length;
   NSString *info=[NSString stringWithFormat:@"%@ · %@\n\n%@ (%@)\n\nCheck that the video matches. The original will stay in Files.",self.item[@"title"],self.item[@"label"],self->filename,WPBytes(length)];
   self->status.text=info;self->options.hidden=YES;self->confirm.hidden=NO;
  });
 });
}
- (void)downloadDidFinish:(WKDownload*)d {
 if(d!=active||closed)return;
 [timer invalidate];timer=nil;active=nil;checking=YES;
 [job update:@"Checking offline playback…" fraction:1];
 [self validateVideo];
}
- (void)prepareMKV:(NSURL*)source size:(long long)length {
 NSNumber *free=nil;
 [dir getResourceValue:&free forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
 if(!WPSpaceAvailable(free,length,NO)){[self fail:@"Not enough storage to prepare this MKV. Choose a smaller file."];return;}
 NSURL *output=WPFile(dir,@"video.mp4");
 NSProgress *token=[NSProgress progressWithTotalUnitCount:100];
 conversion=token;
 [self showPreparation:0];
 dispatch_async(dispatch_get_global_queue(QOS_CLASS_USER_INITIATED,0),^{
  __block int last=0;
  int result=WPRemux(source.fileSystemRepresentation,output.fileSystemRepresentation,^int(double fraction){
   int percent=MIN(99,(int)(fraction*100));
   if(percent>last){
    last=percent;
    dispatch_async(dispatch_get_main_queue(),^{if(self->conversion==token)[self showPreparation:percent];});
   }
   return token.cancelled;
  });
  dispatch_async(dispatch_get_main_queue(),^{
   if(self->closed||self->conversion!=token)return;
   self->conversion=nil;
   if(result!=0){[self fail:result==-2?@"Unsupported MKV tracks. Choose H.264 or HEVC with AAC, AC-3 or E-AC-3 audio.":@"Couldn’t prepare this file. Check storage or choose a different MP4 or MKV."];return;}
   if(!self->systemTransfer&&![NSFileManager.defaultManager removeItemAtURL:source error:nil]){[self fail:@"Couldn’t finish preparing the offline copy."];return;}
   self->file=output;self->expected=0;
   [self validateVideo];
  });
 });
}
- (void)showPreparation:(int)percent {
 NSString *message=[NSString stringWithFormat:@"Preparing MKV for iPhone  ·  %d%%",percent];
 status.text=message;bar.progress=percent/100.f;[job update:message fraction:percent/100.];
}
- (void)validateVideo {
 confirm.hidden=!job;
 bar.progress=1;
 status.text=@"Checking offline playback…";
 NSURL *local=file;
 NSNumber *size=nil;[local getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
 if(!size.longLongValue||(expected>0&&expected!=size.longLongValue)){[self fail:@"Incomplete transfer. Tap Restart."];return;}
 NSFileHandle *probe=[NSFileHandle fileHandleForReadingFromURL:local error:nil];
 NSData *signature=[probe readDataUpToLength:4 error:nil];[probe closeFile];
 if([local.pathExtension isEqual:@"mkv"]||[signature isEqualToData:[NSData dataWithBytes:"\x1a\x45\xdf\xa3" length:4]]){
  if([local.lastPathComponent isEqual:@"video.mp4"]){
   NSURL *source=WPFile(dir,@"source.mkv");
   if(![NSFileManager.defaultManager moveItemAtURL:local toURL:source error:nil]){[self fail:@"Couldn’t prepare the downloaded MKV."];return;}
   file=source;
  }
  [self prepareMKV:file size:size.longLongValue];return;
 }
 [job update:@"Checking offline playback…" fraction:1];
 AVURLAsset *asset=[AVURLAsset URLAssetWithURL:local options:@{AVURLAssetReferenceRestrictionsKey:@(AVAssetReferenceRestrictionForbidAll)}];
 [asset loadValuesAsynchronouslyForKeys:@[@"playable",@"tracks",@"duration"] completionHandler:^{
  dispatch_async(dispatch_get_main_queue(),^{
   if(self->closed||self->file!=local)return;
   double duration=CMTimeGetSeconds(asset.duration);
   if(!isfinite(duration)||duration<=0||duration>=86400||!asset.playable||asset.hasProtectedContent||![asset tracksWithMediaType:AVMediaTypeVideo].count){
    [self fail:@"This file can’t play on this iPhone. Choose an H.264 MP4."];return;
   }
   NSMutableDictionary *record=[self.item mutableCopy];
   [record addEntriesFromDictionary:@{@"bytes":size,@"duration":@(duration),@"file":local.lastPathComponent,@"name":self->filename?:@"Video",@"date":NSDate.date}];
   NSURL *root=WPFolder();
   if(!root||![record writeToURL:WPFile(self->dir,@"info.plist") atomically:YES]||
      ![NSFileManager.defaultManager moveItemAtURL:self->dir toURL:WPFile(root,self->dir.lastPathComponent) error:nil]){
    [self fail:@"Couldn’t save the video. Check storage."];return;
   }
   if(self->systemTransfer){
    NSURL *saved=WPFile(root,self->dir.lastPathComponent);
    [NSFileManager.defaultManager removeItemAtURL:WPFile(saved,@"source.mkv") error:nil];
    [NSFileManager.defaultManager removeItemAtURL:WPFile(saved,WPManifest) error:nil];
   }
   self->checking=NO;self->dir=nil;self->file=nil;self->handedOff=YES;self->options.hidden=YES;self->confirm.hidden=YES;
   self->status.text=@"Saved to Downloads. Available without a connection.";
   WPJob *completed=self->job;self->job=nil;[completed finish:nil];
   [self->web stopLoading];self->web.hidden=YES;
   self.navigationItem.rightBarButtonItem=nil;
   self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemDone target:self action:@selector(close)];
  });
 }];
}
@end

// Imported text stays local. Never interpret subtitle markup as HTML or JavaScript.
static double WPTime(NSString *value){
 NSArray *p=[[value stringByReplacingOccurrencesOfString:@"," withString:@"."] componentsSeparatedByString:@":"];
 if(p.count<2||p.count>3)return -1;
 double t=0;
 for(NSString *part in p)t=t*60+part.doubleValue;
 return t;
}
static NSArray *WPCues(NSString *text){
 if(!text.length)return @[];
 NSString *normalized=[[text stringByReplacingOccurrencesOfString:@"\r\n" withString:@"\n"] stringByReplacingOccurrencesOfString:@"\r" withString:@"\n"];
 NSRegularExpression *re=[NSRegularExpression regularExpressionWithPattern:@"^\\s*((?:\\d+:)?\\d{2}:\\d{2}[.,]\\d{1,3})\\s+-->\\s+((?:\\d+:)?\\d{2}:\\d{2}[.,]\\d{1,3})" options:0 error:nil];
 NSMutableArray *cues=[NSMutableArray array];
 for(NSString *block in [normalized componentsSeparatedByString:@"\n\n"]){
  NSArray *lines=[block componentsSeparatedByString:@"\n"];
  for(NSUInteger i=0;i+1<lines.count;i++){
   NSString *line=lines[i];
   if(line.length>250||![line containsString:@"-->"])continue;
   NSTextCheckingResult *m=[re firstMatchInString:line options:0 range:NSMakeRange(0,line.length)];
   if(!m)continue;
   double a=WPTime([line substringWithRange:[m rangeAtIndex:1]]),b=WPTime([line substringWithRange:[m rangeAtIndex:2]]);
   if(a<0||b<=a||b>86400)continue;
   NSString *label=[[lines subarrayWithRange:NSMakeRange(i+1,lines.count-i-1)] componentsJoinedByString:@"\n"];
   if(label.length>1200)break;
   label=[label stringByReplacingOccurrencesOfString:@"<[^>]*>" withString:@"" options:NSRegularExpressionSearch range:NSMakeRange(0,label.length)];
   [cues addObject:@[@(a),@(b),label]];break;
  }
 }
 [cues sortUsingComparator:^NSComparisonResult(NSArray *a,NSArray *b){return [a[0] compare:b[0]];}];
 return cues;
}
static NSString *WPCaption(NSArray *cues,double t){
 NSInteger lo=0,hi=cues.count;
 while(lo<hi){
  NSInteger mid=(lo+hi)/2;
  if([cues[mid][0] doubleValue]<=t)lo=mid+1;else hi=mid;
 }
 return lo&&[cues[lo-1][1] doubleValue]>t?cues[lo-1][2]:nil;
}
static NSString *WPClock(NSInteger seconds){
 return [NSString stringWithFormat:@"%ld:%02ld",(long)(seconds/60),(long)(seconds%60)];
}
static NSURL *WPItemDir(NSDictionary *row){
 NSString *uid=row[@"uuid"];
 if(![uid isKindOfClass:NSString.class]||![[NSUUID alloc] initWithUUIDString:uid])return nil;
 return WPFile(WPFolder(),uid);
}
// UIKit can extend a grouped table header beyond the visible table. Size its
// content to the intersection with the viewport, including after rotation.
@interface WPDownloadsHeader : UIView
@property(nonatomic,weak) UITableView *table;
@property(nonatomic,strong) UIView *content;
@end
@implementation WPDownloadsHeader
- (void)layoutSubviews {
 [super layoutSubviews];
 CGRect visible=[self convertRect:self.table.bounds fromView:self.table];
 CGFloat left=MAX(0,CGRectGetMinX(visible));
 CGFloat right=MIN(CGRectGetWidth(self.bounds),CGRectGetMaxX(visible));
 if(right>left)self.content.frame=CGRectMake(left,0,right-left,CGRectGetHeight(self.bounds));
}
@end
@interface WPLibrary : UITableViewController <UIDocumentPickerDelegate>
@property(nonatomic,copy) NSString *scope;
@property(nonatomic,copy) NSDictionary *(^position)(NSDictionary *);
@property(nonatomic,copy) void (^save)(NSDictionary *,NSInteger,NSInteger,BOOL);
@end
@implementation WPLibrary {
 NSMutableArray *rows;
 NSArray<WPJob*> *transfers;
 UIView *cards;
 UILabel *diskUsage;
 NSDictionary *selected,*playing;
 AVPlayer *player;
 id tick,end;
 BOOL completed;
 NSInteger last;
 NSArray *cues;
 UILabel *subtitle;
}
- (void)viewDidLoad {
 [super viewDidLoad];self.title=@"Downloads";
 self.view.backgroundColor=rgb(0x090b10);
 self.tableView.contentInsetAdjustmentBehavior=UIScrollViewContentInsetAdjustmentNever;
 WPDownloadsHeader *container=[[WPDownloadsHeader alloc] initWithFrame:CGRectMake(0,0,CGRectGetWidth(self.view.bounds),82)];
 container.table=self.tableView;
 UIView *header=[[UIView alloc] initWithFrame:container.bounds];
 container.content=header;[container addSubview:header];
 UILabel *title=[[UILabel alloc] initWithFrame:CGRectMake(16,10,CGRectGetWidth(header.bounds)-32,36)];
 title.autoresizingMask=UIViewAutoresizingFlexibleWidth;
 title.text=@"Downloads";title.font=[UIFont systemFontOfSize:26 weight:UIFontWeightBold];
 title.accessibilityTraits=UIAccessibilityTraitHeader;
 [header addSubview:title];
 diskUsage=[[UILabel alloc] initWithFrame:CGRectMake(16,48,CGRectGetWidth(header.bounds)-32,24)];
 diskUsage.autoresizingMask=UIViewAutoresizingFlexibleWidth;diskUsage.adjustsFontSizeToFitWidth=YES;
 diskUsage.textColor=rgb(0xb3bece);diskUsage.font=[UIFont systemFontOfSize:14];
 [header addSubview:diskUsage];self.tableView.tableHeaderView=container;
 [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(background:) name:UIApplicationWillResignActiveNotification object:nil];
 [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(jobsChanged:) name:WPTransfersChanged object:nil];
 [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(progressChanged:) name:WPTransferProgress object:nil];
 [self refresh];
}
- (void)jobsChanged:(NSNotification*)note {
 WPJob *record=note.object;
 if([record.item[@"scope"] isEqual:self.scope])[self refresh];
}
- (void)viewDidLayoutSubviews {
 [super viewDidLayoutSubviews];
 [self.tableView.tableHeaderView setNeedsLayout];
}
- (void)progressChanged:(NSNotification*)note {
 NSUInteger i=[transfers indexOfObjectIdenticalTo:note.object];
 if(i!=NSNotFound&&i<cards.subviews.count)[self updateCard:cards.subviews[i] job:transfers[i]];
}
- (void)updateCard:(UIView*)card job:(WPJob*)record {
 UILabel *detail=[card viewWithTag:1];
 UIProgressView *line=[card viewWithTag:2];
 UIActivityIndicatorView *spinner=[card viewWithTag:3];
 detail.text=record.message;
 detail.textColor=record.failed?rgb(0xffbd85):rgb(0xd8ddea);
 line.hidden=record.failed||record.fraction<0;line.progress=MAX(0,record.fraction);
 if(record.fraction<0&&!record.failed)[spinner startAnimating];else [spinner stopAnimating];
}
- (void)rebuildTransfers {
 transfers=[WPJob forScope:self.scope];
 [cards removeFromSuperview];
 WPDownloadsHeader *header=(WPDownloadsHeader*)self.tableView.tableHeaderView;
 CGFloat w=CGRectGetWidth(header.content.bounds),y=0;
 cards=[[UIView alloc] initWithFrame:CGRectMake(0,82,w,0)];
 cards.autoresizingMask=UIViewAutoresizingFlexibleWidth;
 for(WPJob *record in transfers){
  CGFloat h=record.failed?148:record.retryInApp?158:110;
  UIView *card=[[UIView alloc] initWithFrame:CGRectMake(16,y,w-32,h)];
  card.backgroundColor=rgb(0x1a202c);card.layer.cornerRadius=16;
  card.autoresizingMask=UIViewAutoresizingFlexibleWidth;
  UILabel *name=[[UILabel alloc] initWithFrame:CGRectMake(14,9,w-146,42)];
  name.numberOfLines=2;name.font=[UIFont systemFontOfSize:16 weight:UIFontWeightSemibold];
  name.text=[NSString stringWithFormat:@"%@ · %@",record.item[@"title"],record.item[@"label"]];
  name.autoresizingMask=UIViewAutoresizingFlexibleWidth;[card addSubview:name];
  UIButton *cancel=[UIButton buttonWithType:UIButtonTypeSystem];
  cancel.frame=CGRectMake(w-120,7,80,44);cancel.autoresizingMask=UIViewAutoresizingFlexibleLeftMargin;
  [cancel setTitle:record.failed?@"Dismiss":@"Cancel" forState:UIControlStateNormal];
  cancel.tag=[transfers indexOfObjectIdenticalTo:record]+100;
  [cancel addTarget:self action:@selector(cancelJob:) forControlEvents:UIControlEventTouchUpInside];[card addSubview:cancel];
  UILabel *detail=[[UILabel alloc] initWithFrame:CGRectMake(14,49,w-60,record.failed?90:record.retryInApp?49:35)];
  detail.numberOfLines=0;detail.font=[UIFont monospacedDigitSystemFontOfSize:14 weight:UIFontWeightMedium];detail.tag=1;
  detail.adjustsFontSizeToFitWidth=YES;detail.minimumScaleFactor=.8;
  detail.autoresizingMask=UIViewAutoresizingFlexibleWidth;[card addSubview:detail];
  UIProgressView *line=[[UIProgressView alloc] initWithProgressViewStyle:UIProgressViewStyleDefault];
  line.frame=CGRectMake(14,89,w-60,6);line.autoresizingMask=UIViewAutoresizingFlexibleWidth;
  line.progressTintColor=rgb(0xc1fa65);line.tag=2;[card addSubview:line];
  UIActivityIndicatorView *spinner=[[UIActivityIndicatorView alloc] initWithActivityIndicatorStyle:UIActivityIndicatorViewStyleMedium];
  spinner.center=CGPointMake(24,record.retryInApp?126:92);spinner.tag=3;[card addSubview:spinner];
  if(record.retryInApp){
   UIButton *retry=[UIButton buttonWithType:UIButtonTypeSystem];
   retry.frame=CGRectMake(48,104,w-96,44);
   retry.autoresizingMask=UIViewAutoresizingFlexibleWidth;
   retry.backgroundColor=rgb(0x303947);retry.layer.cornerRadius=11;
   [retry setTitle:@"Retry in App" forState:UIControlStateNormal];
   retry.tag=cancel.tag;
   [retry addTarget:self action:@selector(retryInApp:) forControlEvents:UIControlEventTouchUpInside];
   [card addSubview:retry];
  }
  [cards addSubview:card];[self updateCard:card job:record];y+=h+10;
 }
 cards.frame=CGRectMake(0,82,w,y);[header.content addSubview:cards];
 CGRect frame=header.frame;frame.size.height=82+y;header.frame=frame;
 self.tableView.tableHeaderView=header;[header setNeedsLayout];
}
- (void)retryInApp:(UIButton*)button {
 NSInteger i=button.tag-100;
 if(i<0||i>=transfers.count)return;
 void (^retry)(void)=transfers[i].retryInApp;
 if(retry)retry();
}
- (void)cancelJob:(UIButton*)button {
 NSUInteger index=button.tag-100;
 if(index>=transfers.count)return;
 WPJob *record=transfers[index];
 if(record.failed){[record finish:nil];return;}
 UIAlertController *ask=[UIAlertController alertControllerWithTitle:@"Cancel download?" message:record.item[@"title"] preferredStyle:UIAlertControllerStyleAlert];
 [ask addAction:[UIAlertAction actionWithTitle:@"Keep downloading" style:UIAlertActionStyleCancel handler:nil]];
 [ask addAction:[UIAlertAction actionWithTitle:@"Cancel download" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *a){
  void (^cancel)(void)=record.cancel;if(cancel)cancel();
 }]];
 [self presentViewController:ask animated:YES completion:nil];
}
- (void)background:(NSNotification*)n {[self checkpoint];}
- (void)viewDidAppear:(BOOL)animated {
 [super viewDidAppear:animated];
 if(player){[self stop];[self refresh];}
}
- (void)refresh {
 rows=[NSMutableArray array];long long bytes=0;
 NSURL *root=WPFolder();
 NSArray *files=root?[NSFileManager.defaultManager contentsOfDirectoryAtURL:root includingPropertiesForKeys:nil options:0 error:nil]:@[];
 for(NSURL *dir in files){
  NSMutableDictionary *r=[NSMutableDictionary dictionaryWithContentsOfURL:WPFile(dir,@"info.plist")];
  if(![r[@"scope"] isEqual:self.scope]||![@[@"video.mp4",@"video.mov"] containsObject:r[@"file"]])continue;
  r[@"uuid"]=dir.lastPathComponent;
  if(!WPItemDir(r)||![NSFileManager.defaultManager fileExistsAtPath:WPFile(dir,r[@"file"]).path])continue;
  bytes+=[r[@"bytes"] longLongValue];[rows addObject:r];
 }
 [rows sortUsingDescriptors:@[[NSSortDescriptor sortDescriptorWithKey:@"date" ascending:NO]]];
 NSNumber *free=nil;[root getResourceValue:&free forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
 diskUsage.text=[NSString stringWithFormat:@"%@ saved  •  %@ available",WPBytes(bytes),free?WPBytes(free.longLongValue):@"—"];
 [self rebuildTransfers];
 [self.tableView reloadData];
}
- (NSInteger)tableView:(UITableView*)tv numberOfRowsInSection:(NSInteger)section{return rows.count;}
- (NSString*)tableView:(UITableView*)tv titleForHeaderInSection:(NSInteger)section{return rows.count?@"Available offline":transfers.count?@"Download tips":@"Save a film or episode";}
- (NSString*)tableView:(UITableView*)tv titleForFooterInSection:(NSInteger)section{
 NSString *hint=rows.count?@"Tap a video to play, add subtitles or remove it. Swipe left to delete.":@"Choose an MP4 or MKV in the player and complete the provider’s check.";
 if(transfers.count||!rows.count)hint=[hint stringByAppendingString:@"\n\nBackground downloads can continue while locked. Don’t swipe WatchPath away. Return to finish preparing the video. For in-app downloads, keep WatchPath open."];
 return [hint stringByAppendingString:@"\n\nMKV preparation uses FFmpeg under LGPL 2.1 or later. Source and license are in the app’s Notices folder."];
}
- (UITableViewCell*)tableView:(UITableView*)tv cellForRowAtIndexPath:(NSIndexPath*)path {
 UITableViewCell *cell=[tv dequeueReusableCellWithIdentifier:@"file"];
 if(!cell)cell=[[UITableViewCell alloc] initWithStyle:UITableViewCellStyleSubtitle reuseIdentifier:@"file"];
 NSDictionary *r=rows[path.row];NSInteger sec=[self.position(r)[@"seconds"] integerValue];
 cell.textLabel.text=r[@"title"];cell.textLabel.numberOfLines=2;
 NSString *file=r[@"name"];
 NSRange resolution=[file rangeOfString:@"(2160|1080|720|480|360)[pP]|4[Kk]" options:NSRegularExpressionSearch];
 NSString *quality=resolution.location==NSNotFound?@"Video":[file substringWithRange:resolution];
 cell.detailTextLabel.numberOfLines=0;cell.detailTextLabel.textColor=rgb(0xb5bed0);
 cell.detailTextLabel.text=[NSString stringWithFormat:@"%@  ·  %@  ·  %@\n%@%@",r[@"label"],quality,WPBytes([r[@"bytes"] longLongValue]),sec?[NSString stringWithFormat:@"Resume at %@",WPClock(sec)]:WPClock([r[@"duration"] integerValue]),[r[@"captions"] boolValue]?@"  ·  CC":@""];
 cell.imageView.image=[UIImage systemImageNamed:@"play.circle.fill"];cell.imageView.tintColor=rgb(0xc1fa65);
 cell.backgroundColor=rgb(0x181d28);cell.accessoryType=UITableViewCellAccessoryDisclosureIndicator;
 return cell;
}
- (void)remove:(NSDictionary*)r {
 UIAlertController *a=[UIAlertController alertControllerWithTitle:@"Remove download?" message:@"Watch progress stays saved. This removes the local video and its imported subtitles." preferredStyle:UIAlertControllerStyleAlert];
 [a addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
 [a addAction:[UIAlertAction actionWithTitle:@"Remove" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *x){
  if(![NSFileManager.defaultManager removeItemAtURL:WPItemDir(r) error:nil])WPAlert(self,@"Couldn’t remove video",@"Try again.");
  [self refresh];
 }]];[self presentViewController:a animated:YES completion:nil];
}
- (void)tableView:(UITableView*)tv commitEditingStyle:(UITableViewCellEditingStyle)style forRowAtIndexPath:(NSIndexPath*)path {
 if(style==UITableViewCellEditingStyleDelete)[self remove:rows[path.row]];
}
- (void)saveCC:(BOOL)on {
 NSMutableDictionary *r=[selected mutableCopy];r[@"captions"]=@(on);
 if(![r writeToURL:WPFile(WPItemDir(r),@"info.plist") atomically:YES])WPAlert(self,@"Can’t save captions",@"Check your available storage.");
 [self refresh];
}
- (void)documentPicker:(UIDocumentPickerViewController*)controller didPickDocumentsAtURLs:(NSArray<NSURL*>*)urls {
 NSURL *url=urls.firstObject;
 NSNumber *length=nil;[url getResourceValue:&length forKey:NSURLFileSizeKey error:nil];
 NSString *text=nil;
 if(length.unsignedLongLongValue>0&&length.unsignedLongLongValue<=4000000)text=[NSString stringWithContentsOfURL:url encoding:NSUTF8StringEncoding error:nil];
 if(!WPCues(text).count||![text writeToURL:WPFile(WPItemDir(selected),@"captions.txt") atomically:YES encoding:NSUTF8StringEncoding error:nil]){
  WPAlert(self,@"Unable to read subtitles",@"Choose a UTF-8 SRT or WebVTT file under 4 MB.");return;
 }
 [self saveCC:YES];
}
- (void)tableView:(UITableView*)tv didSelectRowAtIndexPath:(NSIndexPath*)path {
 [tv deselectRowAtIndexPath:path animated:YES];
 selected=rows[path.row];NSDictionary *r=selected,*p=self.position(r);
 if(!p){WPAlert(self,@"Profile changed",@"Reopen Downloads from your original profile.");return;}
 NSInteger seconds=[p[@"seconds"] integerValue],duration=[r[@"duration"] integerValue];
 if(seconds>=duration-2)seconds=0;
 NSString *message=[NSString stringWithFormat:@"%@  ·  %@\n%@",r[@"label"],WPClock(duration),r[@"name"]];
 if([p[@"duration"] integerValue]&&labs([p[@"duration"] integerValue]-duration)>5)message=[message stringByAppendingString:@"\nThis version has a different runtime. Your saved time may be offset."];
 UIAlertController *a=[UIAlertController alertControllerWithTitle:r[@"title"] message:message preferredStyle:UIAlertControllerStyleActionSheet];
 if(seconds)[a addAction:[UIAlertAction actionWithTitle:[@"Resume at " stringByAppendingString:WPClock(seconds)] style:0 handler:^(UIAlertAction *x){[self play:r start:seconds];}]];
 [a addAction:[UIAlertAction actionWithTitle:seconds?@"Play from start":@"Play offline" style:0 handler:^(UIAlertAction *x){[self play:r start:0];}]];
 if([NSFileManager.defaultManager fileExistsAtPath:WPFile(WPItemDir(r),@"captions.txt").path]){
  [a addAction:[UIAlertAction actionWithTitle:[r[@"captions"] boolValue]?@"Use built-in captions":@"Use imported subtitles" style:0 handler:^(UIAlertAction *x){[self saveCC:![r[@"captions"] boolValue]];}]];
 }
 [a addAction:[UIAlertAction actionWithTitle:@"Import subtitles (SRT or VTT)" style:0 handler:^(UIAlertAction *x){
  UIDocumentPickerViewController *picker=[[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[[UTType typeWithFilenameExtension:@"srt"]?:UTTypePlainText,[UTType typeWithFilenameExtension:@"vtt"]?:UTTypePlainText,UTTypePlainText] asCopy:YES];
  picker.delegate=self;[self presentViewController:picker animated:YES completion:nil];
 }]];
 [a addAction:[UIAlertAction actionWithTitle:@"Remove download" style:UIAlertActionStyleDestructive handler:^(UIAlertAction *x){[self remove:r];}]];
 [a addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:nil]];
 a.popoverPresentationController.sourceView=[tv cellForRowAtIndexPath:path];
 [self presentViewController:a animated:YES completion:nil];
}
- (void)checkpoint {
 if(!player||completed)return;
 double seconds=CMTimeGetSeconds(player.currentTime);
 if(!isfinite(seconds)||seconds<1||last==(NSInteger)seconds)return;
 last=(NSInteger)seconds;
 self.save(playing,last,[playing[@"duration"] integerValue],NO);
}
- (void)stop {
 [player pause];[self checkpoint];
 if(tick)[player removeTimeObserver:tick];tick=nil;
 if(end)[NSNotificationCenter.defaultCenter removeObserver:end];end=nil;
 player=nil;playing=nil;subtitle=nil;cues=nil;
}
- (void)play:(NSDictionary*)r start:(NSInteger)seconds {
 if(!self.position(r))return;
 NSURL *dir=WPItemDir(r);
 AVURLAsset *asset=[AVURLAsset URLAssetWithURL:WPFile(dir,r[@"file"]) options:@{AVURLAssetReferenceRestrictionsKey:@(AVAssetReferenceRestrictionForbidAll)}];
 AVPlayerItem *media=[AVPlayerItem playerItemWithAsset:asset];
 playing=r;completed=NO;last=-1;
 player=[AVPlayer playerWithPlayerItem:media];
 player.allowsExternalPlayback=NO;
 AVPlayerViewController *screen=[AVPlayerViewController new];screen.player=player;screen.allowsPictureInPicturePlayback=NO;
 if([r[@"captions"] boolValue]){
  cues=WPCues([NSString stringWithContentsOfURL:WPFile(dir,@"captions.txt") encoding:NSUTF8StringEncoding error:nil]);
  AVMediaSelectionGroup *g=[asset mediaSelectionGroupForMediaCharacteristic:AVMediaCharacteristicLegible];
  if(g&&g.allowsEmptySelection)[media selectMediaOption:nil inMediaSelectionGroup:g];
  subtitle=[UILabel new];subtitle.numberOfLines=4;subtitle.textAlignment=NSTextAlignmentCenter;
  subtitle.font=[UIFont systemFontOfSize:18 weight:UIFontWeightSemibold];subtitle.textColor=UIColor.whiteColor;
  subtitle.backgroundColor=[UIColor colorWithWhite:0 alpha:0.7];subtitle.translatesAutoresizingMaskIntoConstraints=NO;
  UIView *overlay=screen.contentOverlayView;[overlay addSubview:subtitle];
  [NSLayoutConstraint activateConstraints:@[[subtitle.centerXAnchor constraintEqualToAnchor:overlay.centerXAnchor],[subtitle.widthAnchor constraintLessThanOrEqualToAnchor:overlay.widthAnchor multiplier:.94],[subtitle.bottomAnchor constraintEqualToAnchor:overlay.safeAreaLayoutGuide.bottomAnchor constant:-52]]];
 }
 __weak WPLibrary *weak=self;
 tick=[player addPeriodicTimeObserverForInterval:CMTimeMake(1,5) queue:dispatch_get_main_queue() usingBlock:^(CMTime time){
  WPLibrary *c=weak;if(!c)return;
  double t=CMTimeGetSeconds(time);if(!isfinite(t))return;
  if(c->cues)c->subtitle.text=WPCaption(c->cues,t);
  if(fabs(t-c->last)>=5)[c checkpoint];
 }];
 end=[NSNotificationCenter.defaultCenter addObserverForName:AVPlayerItemDidPlayToEndTimeNotification object:media queue:NSOperationQueue.mainQueue usingBlock:^(NSNotification *n){
  WPLibrary *c=weak;if(!c)return;c->completed=YES;c.save(r,0,[r[@"duration"] integerValue],YES);
 }];
 screen.modalPresentationStyle=UIModalPresentationFullScreen;
 [self presentViewController:screen animated:YES completion:^{
  if(seconds)[media seekToTime:CMTimeMake(seconds,1) toleranceBefore:kCMTimeZero toleranceAfter:kCMTimeZero completionHandler:^(BOOL ok){[weak resume];}];
  else [weak resume];
 }];
}
- (void)resume {[player play];}
@end

// Only the current BingeAPI frame may request a new download sheet.
// Do not inherit the catalog's script handlers or permit arbitrary popups.
@interface WPDownloadHook : NSObject <WKUIDelegate>
@property(nonatomic,weak) UIViewController *host;
@property(nonatomic,copy) void (^showDownloads)(void);
@property(nonatomic,copy) NSDictionary *(^resolve)(NSString *,NSString *,NSNumber *);
@property(nonatomic,assign) BOOL busy;
@end
@implementation WPDownloadHook
- (BOOL)handle:(WKNavigationAction*)a web:(WKWebView*)web {
 WKSecurityOrigin *o=a.sourceFrame.securityOrigin;
 if(a.targetFrame||a.sourceFrame.mainFrame||![o.protocol isEqual:@"https"]||![o.host isEqual:@"bingeapi.st"]||!WPPickerURL(a.request.URL))return NO;
 if(self.busy||self.host.presentedViewController)return YES;
 self.busy=YES;
 NSString *script=@"(()=>{const f=document.querySelector('dialog.catalog-player[open] .catalog-stage iframe, #stage iframe'); if(!f)return null;const u=new URL(f.src);if(u.origin!=='https://bingeapi.st'||!u.pathname.startsWith('/embed/'))return null;return [u.pathname.slice(7),f.title,document.querySelector('#episodes')?.selectedIndex ?? -1]})()";
 [web evaluateJavaScript:script completionHandler:^(id data,NSError *error){
  self.busy=NO;
  if(!self.host.view.window||self.host.presentedViewController||![data isKindOfClass:NSArray.class]||[data count]!=3)return;
  if(![data[0] isKindOfClass:NSString.class]||![data[1] isKindOfClass:NSString.class]||![data[2] isKindOfClass:NSNumber.class])return;
  NSDictionary *item=self.resolve?self.resolve(data[0],data[1],data[2]):nil;
  if(!item){WPAlert(self.host,@"Download unavailable",@"Use the Main profile and open a supported movie or episode.");return;}
  WPJob *existing=[WPJob matching:item];
  if(existing&&!existing.failed){WPAlert(self.host,@"Already downloading",@"Open Downloads to see this video’s progress.");return;}
  WPTransfer *screen=[WPTransfer new];screen.item=item;screen.initial=a.request;screen.showDownloads=self.showDownloads;
  UINavigationController *nav=[[UINavigationController alloc] initWithRootViewController:screen];
  nav.modalPresentationStyle=UIModalPresentationFullScreen;nav.view.tintColor=rgb(0xc1fa65);
  [self.host presentViewController:nav animated:YES completion:nil];
 }];
 return YES;
}
- (WKWebView*)webView:(WKWebView*)web createWebViewWithConfiguration:(WKWebViewConfiguration*)cfg forNavigationAction:(WKNavigationAction*)a windowFeatures:(WKWindowFeatures*)wf {
 [self handle:a web:web];return nil;
}
@end
