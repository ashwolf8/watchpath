#include "../Source/NoticeSwipe.h"
#include <assert.h>

int main(void) {
 assert(wpNoticeLeft(-12,2));
 assert(!wpNoticeLeft(12,0));
 assert(!wpNoticeLeft(-6,18));
 assert(!wpNoticeLeft(-6,-18));
 assert(wpNoticeCommit(-72,0,0));
 assert(wpNoticeCommit(-100,-24,-120));
 assert(wpNoticeCommit(-36,8,-720));
 assert(!wpNoticeCommit(-36,8,-40));
 assert(!wpNoticeCommit(-12,0,-900));
 assert(!wpNoticeCommit(-80,90,-800));
 assert(!wpNoticeCommit(80,0,800));
 assert(!wpNoticeCommit(-85,0,600));
 assert(wpNoticeHorizontal(12,2));
 assert(!wpNoticeHorizontal(12,-16));
 assert(wpNoticeDelete(92,0,0));
 assert(wpNoticeDelete(118,-18,800));
 assert(!wpNoticeDelete(91,0,1200));
 assert(!wpNoticeDelete(110,90,450));
 assert(!wpNoticeDelete(-100,0,-800));
 assert(!wpNoticeDelete(100,0,-480));
 assert(!wpNoticeCommit(110,0,800));
 return 0;
}
