using LibVLCSharp.Shared;
using System.Text;
using System.Text.Json;

internal static class NativeCommands
{
    internal sealed record Command(int Id,string Name,double Value);
    internal static Command? Read(TextReader reader)
    {
        var line=new StringBuilder(128);
        bool oversized=false;
        // Discard the remainder of an oversized frame without growing memory
        // or terminating the command loop. EOF still closes the pipe.
        while(true){int c=reader.Read();if(c<0)return null;if(c=='\n')break;if(line.Length>=256){oversized=true;continue;}line.Append((char)c);}
        if(oversized)return new(0,"invalid",0);
        try{
            using var json=JsonDocument.Parse(line.ToString());var r=json.RootElement;
            if(!r.TryGetProperty("id",out var id)||!id.TryGetInt32(out int n)||n<1||!r.TryGetProperty("name",out var name)||name.ValueKind!=JsonValueKind.String)return new(0,"invalid",0);
            string cmd=name.GetString()??"";double value=0;
            bool hasValue=r.TryGetProperty("value",out var v);
            if(hasValue&&(v.ValueKind!=JsonValueKind.Number||!v.TryGetDouble(out value)||!double.IsFinite(value)))return new(n,"invalid",0);
            if((cmd=="seek"||cmd=="volume"||cmd=="audio-level"||cmd=="audio-toggle"||cmd=="audio-delay"||cmd=="audio-track"||cmd=="picture-adjust"||cmd=="picture-view"||cmd=="deinterlace"||cmd=="chapter"||cmd=="rate"||cmd=="subtitle-delay"||cmd=="subtitle-track"||cmd=="subtitle-replace"||cmd=="snapshot"||cmd=="viewport")&&!hasValue)return new(n,"invalid",0);
            return new(n,cmd,value);
        }catch{return new(0,"invalid",0);}
    }
    internal static bool Apply(Command c,MediaPlayer player,Media media,string? sessionSidecar=null)
    {
        try{
            switch(c.Name){
                case "toggle":if(player.IsPlaying){player.SetPause(true);return true;}return Play(player,media);
                case "pause":if(player.State!=VLCState.Ended)player.SetPause(true);return true;
                case "play":return Play(player,media);
                case "mute":if(player.AudioTrack<0||player.Volume<0)return false;player.Mute=!player.Mute;return true;
                case "seek":if(c.Value<0||c.Value>360000000||!player.IsSeekable||player.Length<=0)return false;player.Time=(long)Math.Min(c.Value,player.Length);return true;
                case "volume":if(player.AudioTrack<0||c.Value<0||c.Value>100)return false;player.Volume=(int)c.Value;return true;
                case "audio-level":
                    if(player.AudioTrack<0||!ValidAudio(c.Value,0))return false;
                    player.Volume=(int)c.Value;player.Mute=c.Value==0;return true;
                case "audio-toggle":
                    if(player.AudioTrack<0||!ValidAudio(c.Value,1)||player.Volume<0)return false;
                    if(player.Volume==0){player.Volume=(int)c.Value;player.Mute=false;}
                    else player.Mute=!player.Mute;
                    return true;
                case "audio-delay":
                    if(!double.IsFinite(c.Value)||Math.Abs(c.Value)>10000||c.Value!=Math.Truncate(c.Value)||player.AudioTrack<0)return false;
                    long audioDelay=(long)c.Value*1000;
                    return player.SetAudioDelay(audioDelay)&&player.AudioDelay==audioDelay;
                case "audio-track":
                    if(!double.IsFinite(c.Value)||c.Value!=Math.Truncate(c.Value)||c.Value<0||c.Value>int.MaxValue)return false;
                    int track=(int)c.Value;
                    return player.AudioTrackDescription.Any(t=>t.Id==track)&&player.SetAudioTrack(track);
                case "frame-next":
                    if(player.VoutCount==0||(player.State!=VLCState.Playing&&player.State!=VLCState.Paused))return false;
                    // VLC input owns frame advancement; no guessed FPS or seek.
                    player.NextFrame();return true;
                case "chapter":
                    if(!double.IsFinite(c.Value)||c.Value!=Math.Truncate(c.Value)||c.Value<0||c.Value>=256||player.ChapterCount>256||c.Value>=player.ChapterCount||!player.IsSeekable)return false;
                    player.Chapter=(int)c.Value;return true; // selection confirmed through player status
                case "picture-view":return ApplyView(player,c.Value);
                case "deinterlace":
                    if(!double.IsFinite(c.Value)||c.Value!=Math.Truncate(c.Value)||c.Value<0||c.Value>3)return false;
                    // Existing LibVLCSharp 3.x API; null disables the filter.
                    // Void upstream setter: ACK means request submitted, not
                    // a verified pixel change or hardware filter readback.
                    player.SetDeinterlace((int)c.Value switch{0=>null,1=>"blend",2=>"yadif",3=>"yadif2x",_=>null});
                    return true;
                case "picture-adjust":return ApplyPicture(player,c.Value);
                case "rate":return c.Value>=.5&&c.Value<=4&&player.SetRate((float)c.Value)==0;
                // LibVLC expects microseconds. The renderer sends an absolute
                // offset in milliseconds relative to the already-exported SRT.
                case "subtitle-delay":
                    if(c.Value < -7200000 || c.Value > 7200000 || player.Spu < 0)return false;
                    long delay=(long)Math.Round(c.Value*1000);
                    player.SetSpuDelay(delay);
                    return player.SpuDelay==delay;
                case "subtitle-track":
                    if(!double.IsFinite(c.Value)||c.Value!=Math.Truncate(c.Value)||c.Value< -1||c.Value>int.MaxValue)return false;
                    int subTrack=(int)c.Value;
                    if(subTrack<0)return player.Spu<0||player.SetSpu(-1);
                    if(!player.SpuDescription.Any(t=>t.Id==subTrack))return false;
                    player.SetSpuDelay(0);
                    return player.SetSpu(subTrack);
                case "subtitle-off":return player.Spu<0||player.SetSpu(-1);
                case "snapshot":
                    if(sessionSidecar==null||!Program.SafeSubtitle(sessionSidecar)||c.Value<1||c.Value>256||c.Value!=Math.Truncate(c.Value)||player.VoutCount==0)return false;
                    string target=Path.Combine(Path.GetDirectoryName(sessionSidecar)!,"snapshot-"+((int)c.Value).ToString(System.Globalization.CultureInfo.InvariantCulture)+".png");
                    if(File.Exists(target)||Directory.Exists(target))return false;
                    return player.TakeSnapshot(0,target,0,0);
                case "subtitle-replace":
                    // Only numbered files in the session's initial sidecar directory.
                    if(sessionSidecar==null||c.Value<1||c.Value>24||c.Value!=Math.Truncate(c.Value))return false;
                    var stem=Path.Combine(Path.GetDirectoryName(sessionSidecar)!,"revision-"+((int)c.Value).ToString(System.Globalization.CultureInfo.InvariantCulture));
                    var candidates=new[]{stem+".srt",stem+".ass",stem+".ssa"}.Where(File.Exists).ToArray();
                    if(candidates.Length!=1)return false;
                    var file=candidates[0];
                    if(!Program.SafeSubtitle(file)||new FileInfo(file).Length==0)return false;
                    if(!player.AddSlave(MediaSlaveType.Subtitle,new Uri(file).AbsoluteUri,true))return false;
                    player.SetSpuDelay(0);
                    return true; // accepted by LibVLC; selection/rendering may be asynchronous
                default:return false;
            }
        }catch{return false;}
    }
    private static bool Play(MediaPlayer player,Media media){
        if(player.State==VLCState.Paused){player.SetPause(false);return true;}
        if(player.IsPlaying)return true;
        // VLC 3 may retain the ended input. Release it before replay.
        if(player.State==VLCState.Ended)player.Stop();
        return player.Play(media);
    }
    // Only fixed values cross the IPC. Each mode clears the other two
    // transformations so a crop never accidentally compounds an aspect or scale.
    internal static bool ApplyView(MediaPlayer player,double value){
        if(!double.IsFinite(value)||value!=Math.Truncate(value)||value<0||value>9||player.VoutCount==0)return false;
        int n=(int)value;
        string? aspect=n switch{1=>"4:3",2=>"16:9",3=>"21:9",_=>null};
        string? crop=n switch{4=>"4:3",5=>"16:9",6=>"21:9",_=>null};
        float scale=n switch{7=>1f,8=>1.5f,9=>2f,_=>0f};
        player.AspectRatio=aspect;
        player.CropGeometry=crop??"";
        player.Scale=scale;
        return (player.AspectRatio??"")== (aspect??"")&&(player.CropGeometry??"")== (crop??"")&&Math.Abs(player.Scale-scale)<.001f;
    }
    // Reuse VLC's own adjust filter; neutral settings release it.
    internal static bool ApplyPicture(MediaPlayer player,double value){
        if(!double.IsFinite(value)||value!=Math.Truncate(value)||value<0||value>0xffffff)return false;
        int n=(int)value,b=n>>16,c=(n>>8)&255,s=n&255;
        if(b<50||b>150||c<50||c>150||s>200)return false;
        bool active=b!=100||c!=100||s!=100;
        // VLC 3 lib/video.c: the enable getter uses find_sub_source_by_name
        // (sub-source, not video-filter). It cannot verify the adjust filter.
        // Set parameters before enabling, reset parameters before disabling.
        // ACK checks actual parameter readback; rendered pixels are a separate gate.
        player.SetAdjustFloat(VideoAdjustOption.Brightness,b/100f);
        player.SetAdjustFloat(VideoAdjustOption.Contrast,c/100f);
        player.SetAdjustFloat(VideoAdjustOption.Saturation,s/100f);
        player.SetAdjustInt(VideoAdjustOption.Enable,active?1:0);
        return Math.Abs(player.AdjustFloat(VideoAdjustOption.Brightness)-b/100f)<.001f
            &&Math.Abs(player.AdjustFloat(VideoAdjustOption.Contrast)-c/100f)<.001f
            &&Math.Abs(player.AdjustFloat(VideoAdjustOption.Saturation)-s/100f)<.001f;
    }
    // LibVLC's volume/mute setters require a real audio output (lib/audio.c).
    // For initial state, never infer success from invoking the setters.
    internal static bool ApplyInitialAudio(MediaPlayer player,int volume,bool muted){
        if(!ValidAudio(volume,0))return false;
        if(muted)player.Mute=true;
        player.Volume=volume;
        player.Mute=muted;
        return player.Volume==volume&&player.Mute==muted;
    }
    internal static bool ValidAudio(double value,int min)=>double.IsFinite(value)&&value>=min&&value<=100&&value==Math.Truncate(value);
    internal static void Ack(Command c,bool ok){Console.WriteLine(JsonSerializer.Serialize(new{@event="ack",id=c.Id,ok}));Console.Out.Flush();}
}
