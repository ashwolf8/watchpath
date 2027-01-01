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
// Stage transfers outside the library so a force-quit leaves no visible or
// permanently allocated partial video. One foreground scene owns transfers.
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
#import "TransferPolicy.h"
static BOOL WPMediaResponse(NSURLResponse *r,NSString *name){
 if(!WPTransferURL(r.URL))return NO;
 if([r isKindOfClass:NSHTTPURLResponse.class]&&[(NSHTTPURLResponse*)r statusCode]!=200)return NO;
 NSString *mime=r.MIMEType.lowercaseString;
 return [@[@"video/mp4",@"video/x-m4v",@"video/quicktime"] containsObject:mime]||
 ([mime isEqual:@"application/octet-stream"]&&[@[@"mp4",@"m4v",@"mov"] containsObject:name.pathExtension.lowercaseString]);
}
@interface WPTransfer : UIViewController <WKUIDelegate,WKNavigationDelegate,WKDownloadDelegate,UIDocumentPickerDelegate>
@property(nonatomic,copy) NSDictionary *item;
@property(nonatomic,strong) NSURLRequest *initial;
@end
@implementation WPTransfer {
 WKWebView *web;
 WKDownload *active;
 NSURL *dir,*file;
 UILabel *status;
 UIProgressView *bar;
 UIStackView *options,*confirm;
 NSTimer *timer;
 BOOL checking,closed,handedOff;
 long long expected;
 NSString *filename;
}
- (void)viewDidLoad {
 [super viewDidLoad];
 self.title=@"Download";
 self.view.backgroundColor=rgb(0x090b10);
 self.navigationItem.leftBarButtonItem=[[UIBarButtonItem alloc] initWithBarButtonSystemItem:UIBarButtonSystemItemClose target:self action:@selector(close)];
 self.navigationItem.rightBarButtonItem=[[UIBarButtonItem alloc] initWithTitle:@"Restart" style:UIBarButtonItemStylePlain target:self action:@selector(retry)];
 WKWebViewConfiguration *config=[WKWebViewConfiguration new];
 // Keep Turnstile's normal browser state between visits, isolated on iOS 17+.
 if(@available(iOS 17.0,*)){
  config.websiteDataStore=[WKWebsiteDataStore dataStoreForIdentifier:[[NSUUID alloc] initWithUUIDString:@"67DB7B54-9382-450E-BA4A-3598BCAB2A88"]];
 }else config.websiteDataStore=WKWebsiteDataStore.defaultDataStore;
 config.defaultWebpagePreferences.allowsContentJavaScript=YES;
 web=[[WKWebView alloc] initWithFrame:CGRectZero configuration:config];
 web.navigationDelegate=self;web.UIDelegate=self;
 status=[UILabel new];status.numberOfLines=0;status.textColor=rgb(0xd8ddea);status.font=[UIFont systemFontOfSize:14 weight:UIFontWeightMedium];
 bar=[UIProgressView new];bar.progressTintColor=rgb(0xc1fa65);
 UIButton *browser=[self option:@"Open in Browser" action:@selector(openBrowser)];
 UIButton *files=[self option:@"Import from Files" action:@selector(importVideo)];
 options=[[UIStackView alloc] initWithArrangedSubviews:@[browser,files]];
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
 handedOff=YES;[web stopLoading];web.hidden=YES;
 status.text=[NSString stringWithFormat:@"%@ · %@\nFinish the check in your browser, save the MP4, then import it from Files.",self.item[@"title"],self.item[@"label"]];
 [UIApplication.sharedApplication openURL:self.initial.URL options:@{} completionHandler:^(BOOL ok){
  if(!ok&&!self->closed)WPAlert(self,@"Couldn’t open browser",@"Tap Restart to try again here.");
 }];
}
- (void)importVideo {
 if(closed||active||checking||self.presentedViewController)return;
 handedOff=YES;[web stopLoading];web.hidden=YES;
 UIDocumentPickerViewController *picker=[[UIDocumentPickerViewController alloc] initForOpeningContentTypes:@[UTTypeMPEG4Movie,UTTypeQuickTimeMovie,[UTType typeWithFilenameExtension:@"m4v"]?:UTTypeMovie] asCopy:NO];
 picker.delegate=self;
 [self presentViewController:picker animated:YES completion:nil];
}
- (void)retry {
 if(active||checking)return;
 status.text=[NSString stringWithFormat:@"%@ · %@\nChoose an MP4 below. If verification stalls, open in your browser and import the saved file.",self.item[@"title"],self.item[@"label"]];
 handedOff=NO;web.hidden=NO;bar.progress=0;[web loadRequest:self.initial];
}
- (void)discard {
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
   self->closed=YES;[self->active cancel:nil];[self discard];[self close];
  }]];
  [self presentViewController:a animated:YES completion:nil];return;
 }
 closed=YES;[web stopLoading];[self dismissViewControllerAnimated:YES completion:nil];
}
- (void)fail:(NSString*)reason {
 [self discard];status.text=reason;bar.progress=0;
}
- (void)tick {
 NSProgress *p=active.progress;
 bar.progress=p.totalUnitCount>0?p.fractionCompleted:0;
 status.text=[NSString stringWithFormat:@"Downloading %@ · %@%@\nKeep WatchPath open until the video is saved.",self.item[@"label"],WPBytes(p.completedUnitCount),p.totalUnitCount>0?[@" of " stringByAppendingString:WPBytes(p.totalUnitCount)]:@""];
}
- (void)webView:(WKWebView*)w decidePolicyForNavigationAction:(WKNavigationAction*)a decisionHandler:(void (^)(WKNavigationActionPolicy))answer {
 NSURL *u=a.request.URL;
 if(closed||active||checking||handedOff){answer(WKNavigationActionPolicyCancel);return;}
 if(a.targetFrame&&!a.targetFrame.mainFrame){
  BOOL ok=WPTransferFrameURL(u);
  answer(ok?WKNavigationActionPolicyAllow:WKNavigationActionPolicyCancel);return;
 }
 if(!WPTransferURL(u)){
  if(a.targetFrame)status.text=@"This server isn’t supported. Restart and choose an MP4 from a supported server.";
  answer(WKNavigationActionPolicyCancel);return;
 }
 if(!a.targetFrame){answer(WKNavigationActionPolicyCancel);[w loadRequest:a.request];return;}
 answer(WKNavigationActionPolicyAllow);
}
- (WKWebView*)webView:(WKWebView*)w createWebViewWithConfiguration:(WKWebViewConfiguration*)config forNavigationAction:(WKNavigationAction*)action windowFeatures:(WKWindowFeatures*)features {
 if(!closed&&!handedOff&&!active&&!checking&&WPTransferURL(action.request.URL))[w loadRequest:action.request];return nil;
}
- (void)webView:(WKWebView*)w decidePolicyForNavigationResponse:(WKNavigationResponse*)r decisionHandler:(void (^)(WKNavigationResponsePolicy))answer {
 NSURLResponse *res=r.response;
 if(closed||handedOff){answer(WKNavigationResponsePolicyCancel);return;}
 if(!active&&!checking&&WPMediaResponse(res,res.suggestedFilename)){answer(WKNavigationResponsePolicyDownload);return;}
 if(!r.canShowMIMEType||[res.MIMEType hasPrefix:@"video/"]){
  if(!active&&!checking)status.text=@"Unsupported file or host. Restart and choose an MP4 from a supported server.";
  answer(WKNavigationResponsePolicyCancel);return;
 }
 answer(WKNavigationResponsePolicyAllow);
}
- (void)webView:(WKWebView*)w didFailProvisionalNavigation:(WKNavigation*)n withError:(NSError*)error {
 if(!handedOff&&!active&&!checking&&error.code!=-999&&![error.domain isEqual:@"WebKitErrorDomain"])status.text=@"Couldn’t connect. Tap Restart or open in your browser.";
}
- (void)accept:(WKDownload*)d {
 if(active||checking||closed||handedOff||self.presentedViewController){[d cancel:nil];return;}
 active=d;d.delegate=self;self.navigationItem.rightBarButtonItem.enabled=NO;options.userInteractionEnabled=NO;options.alpha=.45;
}
- (void)webView:(WKWebView*)w navigationResponse:(WKNavigationResponse*)r didBecomeDownload:(WKDownload*)d {[self accept:d];}
- (void)webView:(WKWebView*)w navigationAction:(WKNavigationAction*)a didBecomeDownload:(WKDownload*)d {[self accept:d];}
- (void)download:(WKDownload*)d willPerformHTTPRedirection:(NSHTTPURLResponse*)r newRequest:(NSURLRequest*)req decisionHandler:(void (^)(WKDownloadRedirectPolicy))answer {
 answer(WPTransferURL(req.URL)?WKDownloadRedirectPolicyAllow:WKDownloadRedirectPolicyCancel);
}
- (void)download:(WKDownload*)d decideDestinationUsingResponse:(NSURLResponse*)r suggestedFilename:(NSString*)name completionHandler:(void (^)(NSURL*))answer {
 if(d!=active){answer(nil);return;}
 if(!WPMediaResponse(r,name)){answer(nil);[self fail:@"This response is not a supported video. Choose an MP4."];return;}
 expected=r.expectedContentLength;
 NSURL *root=WPFolder();
 NSNumber *free=nil;
 [root getResourceValue:&free forKey:NSURLVolumeAvailableCapacityForImportantUsageKey error:nil];
 if(!root||(free&&free.longLongValue<MAX(0,expected)+67108864LL)){
  answer(nil);[self fail:@"There isn’t enough storage. Remove a download or choose a smaller file."];return;
 }
 dir=[WPStaging() URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
 if(![NSFileManager.defaultManager createDirectoryAtURL:dir withIntermediateDirectories:YES attributes:@{NSFileProtectionKey:NSFileProtectionCompleteUntilFirstUserAuthentication} error:nil]){
  answer(nil);[self fail:@"Can’t open local storage."];return;
 }
 filename=name.lastPathComponent;
 file=WPFile(dir,[r.MIMEType isEqual:@"video/quicktime"]?@"video.mov":@"video.mp4");
 NSString *info=[NSString stringWithFormat:@"%@ · %@\n\n%@\n%@\n\nCheck that the file matches this episode. Only save videos you can download.",self.item[@"title"],self.item[@"label"],filename,expected>0?WPBytes(expected):@"Size unknown"];
 UIAlertController *ask=[UIAlertController alertControllerWithTitle:@"Save for offline playback?" message:info preferredStyle:UIAlertControllerStyleAlert];
 [ask addAction:[UIAlertAction actionWithTitle:@"Cancel" style:UIAlertActionStyleCancel handler:^(UIAlertAction *a){answer(nil);[self fail:@"Download cancelled."];}]];
 [ask addAction:[UIAlertAction actionWithTitle:@"Save" style:UIAlertActionStyleDefault handler:^(UIAlertAction *a){
  if(self->active!=d){answer(nil);return;}
  self->web.userInteractionEnabled=NO;
  self->timer=[NSTimer scheduledTimerWithTimeInterval:0.5 target:self selector:@selector(tick) userInfo:nil repeats:YES];
  [self tick];answer(self->file);
 }]];
 [self presentViewController:ask animated:YES completion:nil];
}
- (void)download:(WKDownload*)d didFailWithError:(NSError*)err resumeData:(NSData*)data {
 if(d==active)[self fail:@"Download interrupted. Check storage and connection, then tap Restart."];
}
- (void)cancelImport {[self fail:@"Import cancelled. The original is still in Files."];}
- (void)documentPickerWasCancelled:(UIDocumentPickerViewController*)picker {
 status.text=@"No file selected. Import the saved MP4 or tap Restart to try the download here.";
}
- (void)documentPicker:(UIDocumentPickerViewController*)controller didPickDocumentsAtURLs:(NSArray<NSURL*>*)urls {
 NSURL *url=urls.firstObject;
 if(closed||checking||active)return;
 if(!WPImportURL(url)){[self fail:@"Select an MP4, M4V or MOV from Files."];return;}
 checking=YES;web.userInteractionEnabled=NO;options.userInteractionEnabled=NO;options.alpha=.45;
 self.navigationItem.rightBarButtonItem.enabled=NO;
 filename=url.lastPathComponent;
 dir=[WPStaging() URLByAppendingPathComponent:NSUUID.UUID.UUIDString isDirectory:YES];
 file=WPFile(dir,[url.pathExtension.lowercaseString isEqual:@"mov"]?@"video.mov":@"video.mp4");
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
   if(space&&space.longLongValue-67108864LL<length){problem=@"Not enough storage for an offline copy. Free some space and import again.";return;}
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
 [self validateVideo];
}
- (void)validateVideo {
 confirm.hidden=YES;
 bar.progress=1;
 status.text=@"Checking offline playback…";
 NSURL *local=file;
 NSNumber *size=nil;[local getResourceValue:&size forKey:NSURLFileSizeKey error:nil];
 if(!size.longLongValue||(expected>0&&expected!=size.longLongValue)){[self fail:@"Incomplete transfer. Tap Restart."];return;}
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
   self->checking=NO;self->dir=nil;self->file=nil;self->handedOff=YES;self->options.hidden=YES;
   self->status.text=@"Saved to Downloads. Available without a connection.";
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
@interface WPLibrary : UITableViewController <UIDocumentPickerDelegate>
@property(nonatomic,copy) NSString *scope;
@property(nonatomic,copy) NSDictionary *(^position)(NSDictionary *);
@property(nonatomic,copy) void (^save)(NSDictionary *,NSInteger,NSInteger,BOOL);
@end
@implementation WPLibrary {
 NSMutableArray *rows;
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
 UIView *header=[[UIView alloc] initWithFrame:CGRectMake(0,0,CGRectGetWidth(self.view.bounds),82)];
 UILabel *title=[[UILabel alloc] initWithFrame:CGRectMake(16,10,CGRectGetWidth(header.bounds)-32,36)];
 title.autoresizingMask=UIViewAutoresizingFlexibleWidth;
 title.text=@"Downloads";title.font=[UIFont systemFontOfSize:26 weight:UIFontWeightBold];
 title.accessibilityTraits=UIAccessibilityTraitHeader;
 [header addSubview:title];
 diskUsage=[[UILabel alloc] initWithFrame:CGRectMake(16,48,CGRectGetWidth(header.bounds)-32,24)];
 diskUsage.autoresizingMask=UIViewAutoresizingFlexibleWidth;diskUsage.adjustsFontSizeToFitWidth=YES;
 diskUsage.textColor=rgb(0xb3bece);diskUsage.font=[UIFont systemFontOfSize:14];
 [header addSubview:diskUsage];self.tableView.tableHeaderView=header;
 [NSNotificationCenter.defaultCenter addObserver:self selector:@selector(background:) name:UIApplicationWillResignActiveNotification object:nil];
 [self refresh];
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
 [self.tableView reloadData];
}
- (NSInteger)tableView:(UITableView*)tv numberOfRowsInSection:(NSInteger)section{return rows.count;}
- (NSString*)tableView:(UITableView*)tv titleForHeaderInSection:(NSInteger)section{return rows.count?@"Available offline":@"Save a film or episode";}
- (NSString*)tableView:(UITableView*)tv titleForFooterInSection:(NSInteger)section{
 return rows.count?@"Tap a video to play, add subtitles or remove it. You can also swipe left to delete. Use the player’s captions menu for built-in tracks. Different cuts may have different timings.":@"While online, open a movie or episode and tap the down arrow in the player. Choose an MP4, complete the provider’s check and tap Save. Keep the app open until it finishes. Files are saved on this iPhone only.";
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
  WPTransfer *screen=[WPTransfer new];screen.item=item;screen.initial=a.request;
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
