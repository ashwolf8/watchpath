// Only local Matroska input and local MP4 output. Compressed packets stay
// intact. Avoid loading a feature-length movie into memory or re-encoding it.
#include <libavformat/avformat.h>
#include <libavcodec/avcodec.h>
#include <libavutil/avutil.h>
#include <stdbool.h>
#include <stdio.h>
#include <unistd.h>

int WPRemux(const char *source,const char *destination,int (^progress)(double)){
 AVFormatContext *in=NULL,*out=NULL;
 AVPacket *p=av_packet_alloc();
 int mapping[128],result=-1,video=-1,audio=0,foundAudio=0;
 int64_t previous[128],frames=0,last=0,bytes=0;
 if(!p||!source||!destination||source[0]!='/'||destination[0]!='/')goto done;
 const AVInputFormat *format=av_find_input_format("matroska");
 if(!format||avformat_open_input(&in,source,format,NULL)<0||in->nb_streams>128)goto done;
 if(avformat_find_stream_info(in,NULL)<0||in->nb_streams>128)goto done;
 if(avformat_alloc_output_context2(&out,NULL,"mp4",destination)<0||!out)goto done;
 bytes=avio_size(in->pb);
 for(int i=0;i<128;i++){mapping[i]=-1;previous[i]=AV_NOPTS_VALUE;}
 for(unsigned i=0;i<in->nb_streams;i++){
  AVStream *from=in->streams[i];
  AVCodecParameters *par=from->codecpar;
  enum AVCodecID id=par->codec_id;
  if(par->codec_type==AVMEDIA_TYPE_VIDEO){
   if(video>=0||(from->disposition&AV_DISPOSITION_ATTACHED_PIC))continue;
   if(id!=AV_CODEC_ID_H264&&id!=AV_CODEC_ID_HEVC)continue;
   video=i;
  }else if(par->codec_type==AVMEDIA_TYPE_AUDIO){
   foundAudio++;
   if(id!=AV_CODEC_ID_AAC&&id!=AV_CODEC_ID_AC3&&id!=AV_CODEC_ID_EAC3)continue;
   audio++;
  }else continue;
  AVStream *to=avformat_new_stream(out,NULL);
  if(!to||avcodec_parameters_copy(to->codecpar,par)<0)goto done;
  mapping[i]=to->index;
  to->time_base=from->time_base;
  to->avg_frame_rate=from->avg_frame_rate;
  to->disposition=from->disposition;
  av_dict_copy(&to->metadata,from->metadata,0);
  to->codecpar->codec_tag=id==AV_CODEC_ID_HEVC?MKTAG('h','v','c','1'):0;
 }
 if(video<0||(foundAudio&&!audio)){result=-2;goto done;}
 if(avio_open(&out->pb,destination,AVIO_FLAG_WRITE)<0||avformat_write_header(out,NULL)<0)goto done;
 int err;
 while((err=av_read_frame(in,p))>=0){
  int i=p->stream_index;
  if(i>=0&&i<128&&mapping[i]>=0){
   AVStream *from=in->streams[i],*to=out->streams[mapping[i]];
   if(i==video)frames++;
   if(p->pts==AV_NOPTS_VALUE)goto done;
   // Matroska may omit the leading decode timestamps for reordered video.
   if(p->dts==AV_NOPTS_VALUE){
    int64_t step=p->duration;
    if(step<=0&&from->avg_frame_rate.num>0)step=av_rescale_q(1,av_inv_q(from->avg_frame_rate),from->time_base);
    if(step<1)step=1;
    p->dts=previous[i]==AV_NOPTS_VALUE?p->pts-step*from->codecpar->video_delay:previous[i]+step;
    if(p->dts>p->pts)p->dts=p->pts;
   }
   if(previous[i]!=AV_NOPTS_VALUE&&p->dts<=previous[i])p->dts=previous[i]+1;
   if(p->pts<p->dts)p->pts=p->dts;
   previous[i]=p->dts;
   p->stream_index=to->index;av_packet_rescale_ts(p,from->time_base,to->time_base);p->pos=-1;
   if(av_interleaved_write_frame(out,p)<0)goto done;
  }
  av_packet_unref(p);
  int64_t at=avio_tell(in->pb);
  if(at-last>2097152){last=at;if(progress&&progress(bytes>0?(double)at/bytes:0))goto done;}
 }
 if(err!=AVERROR_EOF||in->pb->error||!frames||av_write_trailer(out)<0||out->pb->error)goto done;
 result=0;
done:
 if(out&&out->pb&&avio_closep(&out->pb)<0)result=-1;
 avformat_free_context(out);avformat_close_input(&in);av_packet_free(&p);
 if(result&&destination&&destination[0]=='/')unlink(destination);
 return result;
}
#ifdef WP_TEST
#include <assert.h>
int main(int argc,char **argv){
 assert(argc==3);
 assert(WPRemux(argv[1],argv[2],NULL)==0);
 AVFormatContext *check=NULL;
 assert(avformat_open_input(&check,argv[2],NULL,NULL)==0);
 assert(avformat_find_stream_info(check,NULL)>=0);
 assert(check->nb_streams==2&&check->duration>1700000&&check->duration<2100000);
 assert(check->streams[0]->codecpar->codec_id==AV_CODEC_ID_HEVC);
 assert(check->streams[0]->codecpar->codec_tag==MKTAG('h','v','c','1'));
 assert(check->streams[1]->codecpar->codec_id==AV_CODEC_ID_EAC3);
 assert(check->streams[1]->codecpar->ch_layout.nb_channels==6);
 assert(check->streams[0]->nb_frames>=42);
 avformat_close_input(&check);
 puts("10-bit HEVC and E-AC-3 5.1 MKV remux test passed.");
}
#endif
