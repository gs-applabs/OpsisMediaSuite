using LibVLCSharp.Shared;
using System.Diagnostics;
using System.Text.Json;

internal static class Program
{
    private static readonly HashSet<string> MediaExt = new(StringComparer.OrdinalIgnoreCase)
    { ".mp4",".m4v",".mkv",".webm",".mov",".avi",".wmv",".flv",".mpg",".mpeg",".ts",".m2ts",".ogv",".3gp",".mp3",".wav",".flac",".ogg",".oga",".opus",".m4a",".aac",".wma",".aiff",".aif" };
    private static bool SafeLocal(string file, HashSet<string> extensions)
    {
        try {
            if (!Path.IsPathFullyQualified(file) || file.Length < 4 || file[1] != ':' || file[2] != '\\' || file.AsSpan(2).Contains(':') ||
                !extensions.Contains(Path.GetExtension(file)) || !File.Exists(file)) return false;
            for (FileSystemInfo? item = new FileInfo(file); item != null; item = item is FileInfo f ? f.Directory : ((DirectoryInfo)item).Parent)
                if ((item.Attributes & FileAttributes.ReparsePoint) != 0) return false;
            return true;
        } catch { return false; }
    }

    internal static bool SafeSubtitle(string file)=>SafeLocal(file,new HashSet<string>(StringComparer.OrdinalIgnoreCase){".srt",".ass",".ssa"})&&new FileInfo(file).Length<=5*1024*1024;

    [STAThread]
    private static int Main(string[] args)
    {
        if(args.Length==1&&args[0]=="--audio-endpoints")return AudioEndpointInventory.Run();
        if(args.Length==1&&args[0]=="--embed-selftest"){ApplicationConfiguration.Initialize();return EmbeddedViewport.SelfTest();}
        if(args.Length==1&&args[0]=="--fullscreen-selftest"){ApplicationConfiguration.Initialize();return FullscreenSelfTest();}
        if(args.Length==1&&args[0]=="--audio-output-selftest")return SelfTestAudioOutputs();
        string audioOutput="auto";
        if(args.Length>=4&&args[^2]=="--audio-output"){
            if((args[0]!="--open"&&args[0]!="--embed"&&args[0]!="--selftest-audio-control")||!ValidAudioOutput(args[^1]))return 2;
            audioOutput=args[^1];args=args[..^2];
        }
        int initialVolume=75;bool initialMuted=false;
        if(args.Length>=5&&args[^3]=="--initial-audio"){
            if((args[0]!="--open"&&args[0]!="--embed"&&args[0]!="--directshow"&&args[0]!="--mf-play"&&args[0]!="--mf-play-selftest")||!int.TryParse(args[^2],out initialVolume)||initialVolume<0||initialVolume>100||(args[^1]!="0"&&args[^1]!="1"))return 2;
            initialMuted=args[^1]=="1"||initialVolume==0;args=args[..^3];
        }
        string decoder="auto";
        if(args.Length>=4&&args[^2]=="--decode-mode"){
            if(args[0]!="--open"&&args[0]!="--embed"&&args[0]!="--selftest")return 2;
            decoder=args[^1];
            if(decoder!="auto"&&decoder!="d3d11va"&&decoder!="dxva2"&&decoder!="none")return 2;
            args=args[..^2];
        }
        bool embedded=args.Length==6&&args[0]=="--embed";
        if (args.Length < 2 || (!embedded&&args.Length > 4) || !SafeLocal(args[1], MediaExt)) return 2;
        EmbeddedViewport? viewport=null;
        if(embedded){
            if(!long.TryParse(args[4],out long hwnd)||hwnd<=0||!uint.TryParse(args[5],out uint pid)||pid==0)return 2;
            viewport=new EmbeddedViewport(new IntPtr(hwnd),pid);if(!viewport.ParentValid())return 2;
        }
        string? sidecar=null;
        if(args.Length==4&&args[0]!="--open")return 2;
        if(embedded||args.Length==4||args[0]=="--selftest-sub"){
            if(args[0]=="--selftest-sub"&&args.Length!=3)return 2;
            sidecar=embedded?args[3]:args[^1];if(!SafeSubtitle(sidecar))return 2;
        }
        long resume=0;if(args.Length>=3&&args[0]!="--selftest-sub"&&(!long.TryParse(args[2],out resume)||resume<0||resume>360000000||(args[0]!="--open"&&args[0]!="--embed"&&args[0]!="--directshow"&&args[0]!="--mf-play")))return 2;
#if CODEC_CI_TEST
        if(args[0]=="--lav-selftest") { try { return DirectShowHost.LavSelfTest(args[1]); } catch(Exception ex) { Console.Error.WriteLine(ex.ToString()); return 7; } }
#endif
        if(args[0]!="--open" && args[0]!="--embed" && args[0]!="--selftest" && args[0]!="--selftest-sub" && args[0]!="--selftest-control" && args[0]!="--selftest-picture" && args[0]!="--selftest-frame" && args[0]!="--selftest-audio-control" && args[0]!="--selftest-pipe" && args[0]!="--directshow" && args[0]!="--directshow-selftest" && args[0]!="--directshow-pipe" && args[0]!="--mf-selftest" && args[0]!="--mf-audio-selftest" && args[0]!="--mf-play" && args[0]!="--mf-play-selftest")return 2;
        try {
            if(args[0]=="--mf-play"||args[0]=="--mf-play-selftest"){ApplicationConfiguration.Initialize();return MediaFoundationPlayback.Run(args[1],resume,args[0]=="--mf-play-selftest",initialVolume,initialMuted);}
            if (args[0] == "--mf-selftest") return MediaFoundationProbe.Run(args[1],true);
            if (args[0] == "--mf-audio-selftest") return MediaFoundationProbe.Run(args[1],false);
            if (args[0] == "--directshow-selftest"||args[0]=="--directshow-pipe") return DirectShowHost.SelfTest(args[1],args[0]=="--directshow-pipe");
            if (args[0] == "--directshow") { ApplicationConfiguration.Initialize(); return DirectShowHost.Run(args[1],resume,initialVolume,initialMuted); }
            Core.Initialize();
            bool selftest = args[0] == "--selftest" || args[0]=="--selftest-sub" || args[0]=="--selftest-control" || args[0]=="--selftest-pipe";
            // No remote URL or caller-supplied VLC arguments. Separate process;
            // this is not an OS sandbox for hostile bitstreams.
            bool audioControlTest=args[0]=="--selftest-audio-control";
            // Real audio output for volume/mute verification; dummy cannot report controls.
            bool pictureTest=args[0]=="--selftest-picture";
            bool frameTest=args[0]=="--selftest-frame";
            using var vlc = frameTest
                ? new LibVLC("--no-video-title-show","--no-sub-autodetect-file","--aout=dummy","--avcodec-hw=none")
                : pictureTest
                ? new LibVLC("--no-video-title-show","--no-sub-autodetect-file","--vout=dummy","--aout=dummy","--avcodec-hw=none")
                : audioControlTest
                ? new LibVLC("--no-video-title-show","--no-sub-autodetect-file","--vout=dummy","--avcodec-hw=none")
                : selftest
                ? new LibVLC("--no-video-title-show","--no-sub-autodetect-file","--vout=dummy","--aout=dummy","--avcodec-hw="+(decoder=="auto"?"any":decoder))
                : new LibVLC("--no-video-title-show","--no-sub-autodetect-file","--avcodec-hw="+(decoder=="auto"?"any":decoder));
            using var player = new MediaPlayer(vlc);
            // The upstream LibVLC output API must be used before playback.
            // Auto retains VLC's own output discovery and fallback policy.
            if(audioOutput!="auto"&&!player.SetAudioOutput(audioOutput)){HostEvent("error",0,0);return 6;}
            using var media = new Media(vlc, args[1], FromType.FromPath);
            if (args[0]=="--selftest-sub") return SelfTestSubtitle(player,media,sidecar!);
            if(args[0]=="--selftest-control")return SelfTestControl(player,media);
            if(audioControlTest)return SelfTestAudioControl(player,media,audioOutput);
            if(frameTest){ApplicationConfiguration.Initialize();return SelfTestFrame(player,media);}
            if(pictureTest)return SelfTestPicture(player,media);
            if(args[0]=="--selftest-pipe")return SelfTestPipe(player,media);
            if (selftest) return SelfTest(player, media);
            ApplicationConfiguration.Initialize();
            using var form = new PlayerWindow(player, media, Path.GetFileName(args[1]),resume,sidecar,viewport,initialVolume,initialMuted);
            Application.Run(form);
            return 0;
        } catch (Exception ex) { Console.Error.WriteLine(ex.GetType().Name); HostEvent("error",0,0); return 1; }
    }

    private static bool ValidAudioOutput(string value)=>value=="auto"||value=="mmdevice"||value=="directsound"||value=="waveout";
    private static int SelfTestAudioOutputs(){
        try{
            Core.Initialize();
            using var vlc=new LibVLC("--no-video-title-show");
            using var player=new MediaPlayer(vlc);
            var results=new Dictionary<string,bool>();
            foreach(string output in new[]{"mmdevice","directsound","waveout"})results[output]=player.SetAudioOutput(output);
            bool invalidRejected=!player.SetAudioOutput("opsis-invalid-output");
            bool ok=results.Values.All(v=>v)&&invalidRejected;
            Console.WriteLine(JsonSerializer.Serialize(new{outputModuleSelection=results,invalidRejected,ok,physicalOutputVerified=false}));
            return ok?0:6;
        }catch(Exception e){Console.Error.WriteLine(e.GetType().Name);return 6;}
    }
    private static int SelfTestPipe(MediaPlayer player,Media media){
        if(!player.Play(media))return 3;
        var clock=Stopwatch.StartNew();
        while(clock.ElapsedMilliseconds<8000&&(!player.IsPlaying||!player.IsSeekable||player.Length<=0))Thread.Sleep(50);
        if(!player.IsPlaying||!player.IsSeekable)return 4;
        clock.Restart();while(clock.ElapsedMilliseconds<2000&&player.AudioTrackDescription.Count(t=>t.Id>=0)<2)Thread.Sleep(30);
        ReportPlayer("ready",player,media);
        // Same protocol parser/actions as the window. Parent owns 45s watchdog.
        for(int i=0;i<16;i++){
            var cmd=NativeCommands.Read(Console.In);if(cmd==null)break;
            bool ok=NativeCommands.Apply(cmd,player,media);
            if(ok&&cmd.Name=="seek"){
                clock.Restart();while(clock.ElapsedMilliseconds<2000&&Math.Abs(player.Time-cmd.Value)>300)Thread.Sleep(30);
                ok=Math.Abs(player.Time-cmd.Value)<=300;
            }
            if(ok&&cmd.Name=="audio-track"){
                clock.Restart();while(clock.ElapsedMilliseconds<2000&&player.AudioTrack!=(int)cmd.Value)Thread.Sleep(30);
                ok=player.AudioTrack==(int)cmd.Value;
            }
            NativeCommands.Ack(cmd,ok);
            ReportPlayer("position",player,media);
        }
        // The real redirected fixture also verifies end-of-stream and replay.
        // Paused is not ended; use the actual LibVLC state, not a time estimate.
        int endSignal=0;
        player.EndReached+=(_,_)=>Interlocked.Exchange(ref endSignal,1);
        int Fail(string stage){Console.Error.WriteLine(JsonSerializer.Serialize(new{stage,state=player.State.ToString(),positionMs=player.Time,durationMs=player.Length,endSignal=Volatile.Read(ref endSignal)}));return 5;}
        // Track selection is asynchronous and can rebuild the decoder while
        // paused. Establish an observed paused/seekable state before the EOF
        // leg rather than assuming the last ACK implies transport settled.
        if(!NativeCommands.Apply(new NativeCommands.Command(12,"pause",0),player,media))return Fail("eof-pause-command");
        clock.Restart();while(clock.ElapsedMilliseconds<3000&&(player.State!=VLCState.Paused||!player.IsSeekable))Thread.Sleep(30);
        if(player.State!=VLCState.Paused||!player.IsSeekable)return Fail("eof-pause-state");
        if(!NativeCommands.Apply(new NativeCommands.Command(13,"seek",1000),player,media))return Fail("eof-seek-command");
        clock.Restart();while(clock.ElapsedMilliseconds<3000&&Math.Abs(player.Time-1000)>300)Thread.Sleep(30);
        if(Math.Abs(player.Time-1000)>300)return Fail("eof-seek-readback");
        Interlocked.Exchange(ref endSignal,0);
        if(!NativeCommands.Apply(new NativeCommands.Command(14,"play",0),player,media))return Fail("resume");
        clock.Restart();while(clock.ElapsedMilliseconds<10000&&Volatile.Read(ref endSignal)==0&&player.State!=VLCState.Ended)Thread.Sleep(30);
        if(Volatile.Read(ref endSignal)==0&&player.State!=VLCState.Ended)return Fail("eof");
        // Preserve the actual completion signal even if the state changes.
        HostEvent("position",player.Time,player.Length,playing:false,ended:true);
        if(!NativeCommands.Apply(new NativeCommands.Command(15,"play",0),player,media))return Fail("replay-command");
        clock.Restart();while(clock.ElapsedMilliseconds<4000&&(!player.IsPlaying||player.Time<100))Thread.Sleep(30);
        if(!player.IsPlaying||player.State==VLCState.Ended||player.Time<100)return Fail("replay-progress");
        ReportPlayer("position",player,media);
        player.Stop();return 0;
    }
    private static int SelfTestControl(MediaPlayer player,Media media){
        if(!player.Play(media))return 3;
        var clock=Stopwatch.StartNew();
        while(clock.ElapsedMilliseconds<8000&&(!player.IsPlaying||!player.IsSeekable||player.Length<=0))Thread.Sleep(50);
        if(!player.IsPlaying||!player.IsSeekable)return 4;
        var pause=NativeCommands.Read(new StringReader("{\"id\":1,\"name\":\"pause\"}\n"));
        var seek=NativeCommands.Read(new StringReader("{\"id\":2,\"name\":\"seek\",\"value\":1500}\n"));
        var invalid=NativeCommands.Read(new StringReader("{\"id\":3,\"name\":\"seek\",\"value\":-1}\n"));
        bool accepted=pause!=null&&seek!=null&&invalid!=null&&NativeCommands.Apply(pause,player,media)&&NativeCommands.Apply(seek,player,media)&&!NativeCommands.Apply(invalid,player,media);
        clock.Restart();while(clock.ElapsedMilliseconds<2500&&Math.Abs(player.Time-1500)>300)Thread.Sleep(50);
        bool position=Math.Abs(player.Time-1500)<=300;
        // Real track and signed delay readback through the production parser.
        bool AudioDelay(string json,long expected){
            var command=NativeCommands.Read(new StringReader(json+"\n"));
            return command!=null&&NativeCommands.Apply(command,player,media)&&player.AudioDelay==expected;
        }
        bool delayPositive=AudioDelay("{\"id\":4,\"name\":\"audio-delay\",\"value\":250}",250000);
        bool delayNegative=AudioDelay("{\"id\":5,\"name\":\"audio-delay\",\"value\":-150}",-150000);
        bool delayReset=AudioDelay("{\"id\":6,\"name\":\"audio-delay\",\"value\":0}",0);
        bool delayRejected=!NativeCommands.Apply(new NativeCommands.Command(7,"audio-delay",10001),player,media);
        bool audioDelayVerified=delayPositive&&delayNegative&&delayReset&&delayRejected;
        bool pictureChanged=NativeCommands.Apply(new NativeCommands.Command(8,"picture-adjust",120*65536+110*256+90),player,media);
        bool pictureInvalid=!NativeCommands.Apply(new NativeCommands.Command(9,"picture-adjust",151*65536+100*256+100),player,media);
        bool pictureReset=NativeCommands.Apply(new NativeCommands.Command(10,"picture-adjust",100*65536+100*256+100),player,media);
        bool pictureVerified=pictureChanged&&pictureInvalid&&pictureReset;
        bool viewAspect=NativeCommands.Apply(new NativeCommands.Command(11,"picture-view",1),player,media)&&player.AspectRatio=="4:3";
        bool viewCrop=NativeCommands.Apply(new NativeCommands.Command(12,"picture-view",5),player,media)&&player.CropGeometry=="16:9"&&string.IsNullOrEmpty(player.AspectRatio);
        bool viewScale=NativeCommands.Apply(new NativeCommands.Command(13,"picture-view",8),player,media)&&Math.Abs(player.Scale-1.5f)<.001f&&string.IsNullOrEmpty(player.CropGeometry);
        bool viewRejected=!NativeCommands.Apply(new NativeCommands.Command(14,"picture-view",10),player,media)&&!NativeCommands.Apply(new NativeCommands.Command(15,"picture-view",1.5),player,media);
        bool viewReset=NativeCommands.Apply(new NativeCommands.Command(16,"picture-view",0),player,media)&&player.Scale==0&&string.IsNullOrEmpty(player.AspectRatio)&&string.IsNullOrEmpty(player.CropGeometry);
        bool viewVerified=viewAspect&&viewCrop&&viewScale&&viewRejected&&viewReset;
        bool deinterlaceRequests=true;
        foreach(int mode in new[]{1,2,3,0})deinterlaceRequests=NativeCommands.Apply(new NativeCommands.Command(20+mode,"deinterlace",mode),player,media)&&deinterlaceRequests;
        bool deinterlaceRejected=!NativeCommands.Apply(new NativeCommands.Command(25,"deinterlace",4),player,media)&&!NativeCommands.Apply(new NativeCommands.Command(26,"deinterlace",1.5),player,media);
        bool chapterRejected=!NativeCommands.Apply(new NativeCommands.Command(27,"chapter",-1),player,media)&&!NativeCommands.Apply(new NativeCommands.Command(28,"chapter",1.5),player,media)&&!NativeCommands.Apply(new NativeCommands.Command(29,"chapter",2),player,media);
        bool chapterRequested=player.ChapterCount==2&&NativeCommands.Apply(new NativeCommands.Command(30,"chapter",1),player,media);
        clock.Restart();while(chapterRequested&&clock.ElapsedMilliseconds<2500&&(player.Chapter!=1||Math.Abs(player.Time-3000)>500))Thread.Sleep(40);
        bool chapterVerified=chapterRequested&&player.Chapter==1&&Math.Abs(player.Time-3000)<=500;
        Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",controlAccepted=accepted,seekVerified=position,positionMs=player.Time,audioDelayVerified,delayPositive,delayNegative,delayReset,delayRejected,pictureVerified,pictureChanged,pictureInvalid,pictureReset,viewVerified,viewAspect,viewCrop,viewScale,viewRejected,viewReset,viewPixelsVerified=false,deinterlaceRequests,deinterlaceRejected,deinterlacePixelsVerified=false,chapterRejected,chapterRequested,chapterVerified,chapterCount=player.ChapterCount,chapter=player.Chapter}));
        player.Stop();return accepted&&position&&audioDelayVerified&&pictureVerified&&viewVerified&&deinterlaceRequests&&deinterlaceRejected&&chapterRejected&&chapterVerified?0:5;
    }
    // A real HWND and a moving fixture. A dummy vout paused immediately after
    // seeking can report only one displayed picture; never treat that as a pass.
    private static int SelfTestFrame(MediaPlayer player,Media media){
        using var form=new Form{Text="OPSIS frame self-test",Width=640,Height=420};
        using var surface=new Panel{Dock=DockStyle.Fill};
        form.Controls.Add(surface);form.Show();Application.DoEvents();
        player.Hwnd=surface.Handle;
        string dir=Path.Combine(Path.GetTempPath(),"opsis-frame-test-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        bool Wait(Func<bool> condition,int ms){
            var clock=Stopwatch.StartNew();
            while(clock.ElapsedMilliseconds<ms){Application.DoEvents();if(condition())return true;Thread.Sleep(20);}
            return condition();
        }
        try{
            if(!player.Play(media))return 3;
            bool moving=Wait(()=>player.IsPlaying&&player.VoutCount>0&&media.Statistics.DisplayedPictures>=5,8000);
            if(!moving){Console.WriteLine(JsonSerializer.Serialize(new{frameVerified=false,reason="no-moving-video-output",displayed=media.Statistics.DisplayedPictures}));return 4;}
            player.SetPause(true);
            bool paused=Wait(()=>player.State==VLCState.Paused,2000);
            if(!paused)return 5;
            // VLC 3 MainLoopStatistics is not periodically called while
            // paused. Compare real rendered images, not cached statistics.
            double? Capture(string name){
                string file=Path.Combine(dir,name+".png");
                if(!player.TakeSnapshot(0,file,0,0))return null;
                double? mean=null;
                Wait(()=>{
                    try{
                        using var bitmap=new Bitmap(file);
                        long sum=0;int samples=0;
                        for(int y=bitmap.Height/4;y<bitmap.Height*3/4;y+=8)
                            for(int x=bitmap.Width/4;x<bitmap.Width*3/4;x+=8){
                                Color p=bitmap.GetPixel(x,y);sum+=p.R+p.G+p.B;samples++;
                            }
                        if(samples==0)return false;
                        mean=sum/(3.0*samples);return true;
                    }catch(IOException){return false;}catch(ArgumentException){return false;}
                },3000);
                return mean;
            }
            double? before=Capture("before"),stable=Capture("stable");
            bool stablePause=before.HasValue&&stable.HasValue&&Math.Abs(before.Value-stable.Value)<2&&player.State==VLCState.Paused;
            int displayedBefore=media.Statistics.DisplayedPictures;
            bool accepted=stablePause&&NativeCommands.Apply(new NativeCommands.Command(11,"frame-next",0),player,media);
            var settle=Stopwatch.StartNew();
            while(settle.ElapsedMilliseconds<400){Application.DoEvents();Thread.Sleep(20);}
            double? after=accepted?Capture("after"):null;
            double? afterStable=accepted?Capture("after-stable"):null;
            bool pixelsChanged=before.HasValue&&after.HasValue&&Math.Abs(after.Value-before.Value)>20;
            bool stillPaused=after.HasValue&&afterStable.HasValue&&Math.Abs(after.Value-afterStable.Value)<2&&player.State==VLCState.Paused;
            bool frameVerified=accepted&&stablePause&&pixelsChanged&&stillPaused;
            Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",moving,paused,stablePause,frameAccepted=accepted,frameVerified,pixelsChanged,stillPaused,before,stable,after,afterStable,displayedBefore,displayedAfter=media.Statistics.DisplayedPictures,countersMayBeStaleWhilePaused=true,physicalDisplayVerified=false}));
            return frameVerified?0:6;
        }finally{player.Stop();form.Close();try{Directory.Delete(dir,true);}catch{}}
    }
    // Real VLC snapshots of a constant-color fixture: parameter readback
    // alone does not establish that the video filter changed rendered pixels.
    private static int SelfTestPicture(MediaPlayer player,Media media){
        string dir=Path.Combine(Path.GetTempPath(),"opsis-picture-test-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        try{
            if(!player.Play(media))return 3;
            var clock=Stopwatch.StartNew();
            while(clock.ElapsedMilliseconds<8000&&(!player.IsPlaying||player.VoutCount==0||player.Time<250))Thread.Sleep(50);
            if(!player.IsPlaying||player.VoutCount==0)return 4;
            string sessionSidecar=Path.Combine(dir,"synced.srt");
            File.WriteAllText(sessionSidecar,"");
            int revision=0;
            double? Capture(string name){
                int id=++revision;
                string file=Path.Combine(dir,"snapshot-"+id+".png");
                Thread.Sleep(500);
                if(!NativeCommands.Apply(new NativeCommands.Command(id,"snapshot",id),player,media,sessionSidecar))return null;
                var wait=Stopwatch.StartNew();
                while(wait.ElapsedMilliseconds<3000){
                    try{
                        using var bitmap=new Bitmap(file);
                        double sum=0;int samples=0;
                        for(int y=bitmap.Height/4;y<bitmap.Height*3/4;y+=8)
                            for(int x=bitmap.Width/4;x<bitmap.Width*3/4;x+=8){
                                Color p=bitmap.GetPixel(x,y);sum+=(p.R+p.G+p.B)/3.0;samples++;
                            }
                        if(samples>0)return sum/samples;
                    }catch(IOException){}catch(ArgumentException){}
                    Thread.Sleep(50);
                }
                return null;
            }
            double? before=Capture("neutral");
            bool applied=NativeCommands.Apply(new NativeCommands.Command(1,"picture-adjust",140*65536+100*256+100),player,media);
            double? after=Capture("bright");
            bool reset=NativeCommands.Apply(new NativeCommands.Command(2,"picture-adjust",100*65536+100*256+100),player,media);
            double? restored=Capture("reset");
            bool pixels=before.HasValue&&after.HasValue&&restored.HasValue&&after.Value-before.Value>12&&Math.Abs(restored.Value-before.Value)<5;
            bool rejected=!NativeCommands.Apply(new NativeCommands.Command(10,"snapshot",0),player,media,sessionSidecar)
                &&!NativeCommands.Apply(new NativeCommands.Command(11,"snapshot",257),player,media,sessionSidecar)
                &&!NativeCommands.Apply(new NativeCommands.Command(12,"snapshot",1),player,media,sessionSidecar)
                &&!NativeCommands.Apply(new NativeCommands.Command(13,"snapshot",4),player,media);
            bool ok=applied&&reset&&pixels&&rejected;
            Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",applied,reset,before,after,restored,pixels,snapshotCommandVerified=pixels,snapshotInvalidRejected=rejected,ok,physicalDisplayVerified=false}));
            return ok?0:6;
        }finally{player.Stop();try{Directory.Delete(dir,true);}catch{}}
    }
    private static int SelfTestAudioControl(MediaPlayer player,Media media,string requestedOutput){
        if(!player.Play(media))return 3;
        var clock=Stopwatch.StartNew();
        while(clock.ElapsedMilliseconds<8000&&(!player.IsPlaying||player.Time<200))Thread.Sleep(50);
        if(!player.IsPlaying)return 4;
        // LibVLC audio output can initialize asynchronously. Inspect every
        // actual setter/readback, not a short-circuited boolean expression.
        // Real Windows audio output is required; no dummy or synthetic readback.
        var audioChecks=new List<object>();
        bool AudioCheck(int id,string name,int value,int expectedVolume,bool expectedMute){
            bool applied=NativeCommands.Apply(new NativeCommands.Command(id,name,value),player,media);
            var wait=Stopwatch.StartNew();
            while(applied&&wait.ElapsedMilliseconds<1500&&(player.Volume!=expectedVolume||player.Mute!=expectedMute))Thread.Sleep(30);
            int actualVolume=player.Volume;bool actualMute=player.Mute;
            bool ok=applied&&actualVolume==expectedVolume&&actualMute==expectedMute;
            audioChecks.Add(new {name,value,applied,expectedVolume,expectedMute,actualVolume,actualMute,ok});
            return ok;
        }
        bool a1=AudioCheck(4,"audio-level",37,37,false);
        bool a2=AudioCheck(5,"audio-level",0,0,true);
        bool a3=AudioCheck(6,"audio-toggle",37,37,false);
        bool a4=AudioCheck(7,"audio-toggle",37,37,true);
        bool a5=AudioCheck(8,"audio-level",62,62,false);
        bool rejected=!NativeCommands.Apply(new NativeCommands.Command(9,"audio-level",101),player,media);
        bool audioVerified=a1&&a2&&a3&&a4&&a5&&rejected;
        Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",output=requestedOutput,audioVerified,audioChecks,invalidRejected=rejected,physicalOutputVerified=false}));
        player.Stop();return audioVerified?0:5;
    }
    private static int SelfTestSubtitle(MediaPlayer player,Media media,string subtitle){
        if(!player.Play(media))return 3;
        var clock=Stopwatch.StartNew();
        while(clock.ElapsedMilliseconds<8000&&!player.IsPlaying)Thread.Sleep(50);
        if(!player.IsPlaying)return 4;
        bool added=player.AddSlave(MediaSlaveType.Subtitle,new Uri(subtitle).AbsoluteUri,true);
        clock.Restart();
        while(clock.ElapsedMilliseconds<4000&&player.SpuDescription.All(t=>t.Id<0))Thread.Sleep(50);
        var tracks=player.SpuDescription.Where(t=>t.Id>=0).ToArray();
        bool selected=tracks.Length>0&&player.SetSpu(tracks[^1].Id);
        if(selected){clock.Restart();while(clock.ElapsedMilliseconds<1000&&player.Spu!=tracks[^1].Id)Thread.Sleep(50);selected=player.Spu==tracks[^1].Id;}
        // Exercise the production command parser and setter on the selected
        // real external track, with signed delay and reset readback.
        bool delayVerified=false;
        var delayChecks=new List<object>();
        if(selected){
            var positive=NativeCommands.Read(new StringReader("{\"id\":1,\"name\":\"subtitle-delay\",\"value\":1250}\n"));
            var negative=NativeCommands.Read(new StringReader("{\"id\":2,\"name\":\"subtitle-delay\",\"value\":-750}\n"));
            var reset=NativeCommands.Read(new StringReader("{\"id\":3,\"name\":\"subtitle-delay\",\"value\":0}\n"));
            var missing=NativeCommands.Read(new StringReader("{\"id\":4,\"name\":\"subtitle-delay\"}\n"));
            // A selected track ID can appear before the subtitle decoder
            // finishes initializing. Poll the real command/readback within
            // a bounded window, retaining each result independently.
            bool VerifyDelay(NativeCommands.Command? command,long expected){
                if(command==null)return false;
                var wait=Stopwatch.StartNew();int attempts=0;bool ack=false;
                do{
                    attempts++;
                    ack=NativeCommands.Apply(command,player,media);
                    if(ack&&player.SpuDelay==expected)break;
                    Thread.Sleep(40);
                }while(wait.ElapsedMilliseconds<800&&player.Spu>=0&&player.State!=VLCState.Ended&&player.State!=VLCState.Error);
                long actual=player.SpuDelay;
                bool ok=ack&&actual==expected;
                delayChecks.Add(new{expected,actual,ack,attempts,track=player.Spu,state=player.State.ToString(),ok});
                return ok;
            }
            bool positiveOk=VerifyDelay(positive,1250000);
            bool negativeOk=VerifyDelay(negative,-750000);
            bool missingRejected=missing!=null&&!NativeCommands.Apply(missing,player,media);
            bool resetOk=VerifyDelay(reset,0);
            delayVerified=positiveOk&&negativeOk&&missingRejected&&resetOk;
            delayChecks.Add(new{missingRejected});
        }
        // Exercise the same numbered-sidecar command used by the live window.
        // Keep the fixture directory until after Stop, since VLC can read lazily.
        string scratch=Path.Combine(Path.GetTempPath(),"opsis-sub-test-"+Guid.NewGuid().ToString("N"));
        bool replacementAccepted=false,replacementSelected=false,offVerified=false,invalidRejected=false;
        try{
            Directory.CreateDirectory(scratch);
            string initial=Path.Combine(scratch,"synced.srt");
            File.Copy(subtitle,initial);
            File.WriteAllText(Path.Combine(scratch,"revision-1.srt"),"1\n00:00:00,500 --> 00:00:03,000\nΔεύτερος υπότιτλος\n",new System.Text.UTF8Encoding(false));
            var previous=player.SpuDescription.Where(t=>t.Id>=0).Select(t=>t.Id).ToHashSet();
            // Pause and seek back, so the short fixture does not end during testing.
            player.SetPause(true);if(player.IsSeekable)player.Time=500;
            invalidRejected=!NativeCommands.Apply(new NativeCommands.Command(10,"subtitle-replace",25),player,media,initial)
                &&!NativeCommands.Apply(new NativeCommands.Command(11,"subtitle-replace",2),player,media,initial)
                &&!NativeCommands.Apply(new NativeCommands.Command(12,"subtitle-replace",1.5),player,media,initial);
            replacementAccepted=NativeCommands.Apply(new NativeCommands.Command(13,"subtitle-replace",1),player,media,initial);
            player.SetPause(false);
            clock.Restart();
            while(clock.ElapsedMilliseconds<2500){
                if(player.Spu>=0&&!previous.Contains(player.Spu)){replacementSelected=true;break;}
                Thread.Sleep(50);
            }
            if(replacementSelected){
                bool off=NativeCommands.Apply(new NativeCommands.Command(14,"subtitle-off",0),player,media,initial);
                clock.Restart();while(clock.ElapsedMilliseconds<1000&&player.Spu>=0)Thread.Sleep(30);
                offVerified=off&&player.Spu<0;
            }
        }finally{
            player.Stop();
            try{Directory.Delete(scratch,true);}catch{}
        }
        Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",externalSubtitleAccepted=added,externalSubtitleSelected=selected,tracks=tracks.Length,delayVerified,delayChecks,replacementAccepted,replacementSelected,offVerified,invalidRejected}));
        return added&&selected&&delayVerified&&replacementAccepted&&replacementSelected&&offVerified&&invalidRejected?0:5;
    }
    private static int SelfTest(MediaPlayer player, Media media)
    {
        if (!player.Play(media)) return 3;
        var clock = Stopwatch.StartNew();
        while (clock.ElapsedMilliseconds < 12000 && player.State != VLCState.Error) {
            if (player.Time >= 500 && player.Length >= 2000 && player.VideoTrackCount >= 1 &&
                player.AudioTrackDescription.Count(t => t.Id >= 0) >= 2 && player.SpuDescription.Any(t => t.Id >= 0)) {
                var audio = player.AudioTrackDescription.Last(t => t.Id >= 0);
                var subtitle = player.SpuDescription.First(t => t.Id >= 0);
                var a = player.SetAudioTrack(audio.Id); var s = player.SetSpu(subtitle.Id);
                var selectedClock=Stopwatch.StartNew();while(selectedClock.ElapsedMilliseconds<2500 && (player.AudioTrack!=audio.Id||player.Spu!=subtitle.Id))Thread.Sleep(50);
                a=a&&player.AudioTrack==audio.Id;s=s&&player.Spu==subtitle.Id;
                Console.WriteLine(JsonSerializer.Serialize(new { engine="libvlc", elapsed=player.Time, length=player.Length,
                    audioTracks=player.AudioTrackDescription.Count(t => t.Id >= 0), subtitleTracks=player.SpuDescription.Count(t => t.Id >= 0), audioSelected=a, subtitleSelected=s }));
                player.SetPause(true);player.Time=2000;
                var seekClock=Stopwatch.StartNew();while(seekClock.ElapsedMilliseconds<2500&&Math.Abs(player.Time-2000)>500)Thread.Sleep(50);
                bool seekOk=Math.Abs(player.Time-2000)<=500;Console.WriteLine(JsonSerializer.Serialize(new{engine="libvlc",seekOk,positionMs=player.Time}));
                player.Stop();
                return a && s && seekOk ? 0 : 4;
            }
            Thread.Sleep(100);
        }
        Console.Error.WriteLine("Native playback/track discovery did not reach expected state: " + player.State);
        player.Stop(); return 5;
    }

    internal static void HostEvent(string kind,long position,long duration,bool? subtitleAccepted=null,bool? playing=null,bool? muted=null,int? volume=null,long? audioDelayMs=null,bool? fullscreen=null,object? audioTracks=null,int? audioTrack=null,bool? audioTracksTruncated=null,string? initialAudioState=null,object? playbackStats=null,bool? ended=null,int? subtitleTrack=null,int? chapterCount=null,int? chapter=null,object? subtitleTracks=null,bool? subtitleTracksTruncated=null){Console.WriteLine(JsonSerializer.Serialize(new{ @event=kind,positionMs=Math.Max(0,position),durationMs=Math.Max(0,duration),subtitleAccepted,playing,muted,volume,audioDelayMs,fullscreen,audioTracks,audioTrack,audioTracksTruncated,initialAudioState,playbackStats,ended,subtitleTrack,chapterCount,chapter,subtitleTracks,subtitleTracksTruncated}));Console.Out.Flush();}
    private static void ReportPlayer(string kind,MediaPlayer player,Media media,bool? subtitleAccepted=null,bool? fullscreen=null,string? initialAudioState=null){
        // IDs belong to this media session; never reuse an index as a VLC ID.
        int selected=player.AudioTrack;
        var tracks=player.AudioTrackDescription.Where(t=>t.Id>=0).DistinctBy(t=>t.Id).ToArray();
        // Keep the selected track in a bounded list even if a file has many tracks.
        var rows=tracks.OrderByDescending(t=>t.Id==selected).Take(16).Select(t=>{
            string name=t.Name??("Track "+t.Id);
            if(name.Length>48)name=name[..48];
            if(name.Length>0&&char.IsHighSurrogate(name[^1]))name=name[..^1];
            return new{id=t.Id,name};
        }).ToArray();
        var subs=player.SpuDescription.Where(t=>t.Id>=0).DistinctBy(t=>t.Id).ToArray();
        var subRows=subs.OrderByDescending(t=>t.Id==player.Spu).Take(16).Select(t=>{
            string name=t.Name??("Track "+t.Id);
            if(name.Length>48)name=name[..48];
            if(name.Length>0&&char.IsHighSurrogate(name[^1]))name=name[..^1];
            return new{id=t.Id,name};
        }).ToArray();
        var s=media.Statistics;
        var stats=new{decodedVideo=s.DecodedVideo,displayedPictures=s.DisplayedPictures,lostPictures=s.LostPictures,decodedAudio=s.DecodedAudio,playedAudioBuffers=s.PlayedAudioBuffers,lostAudioBuffers=s.LostAudioBuffers};
        HostEvent(kind,player.Time,player.Length,subtitleAccepted,player.IsPlaying,player.Mute,player.Volume,player.AudioDelay/1000,fullscreen,rows,selected,tracks.Length>16,initialAudioState,stats,player.State==VLCState.Ended,player.Spu,Math.Max(0,player.ChapterCount),player.ChapterCount>0?player.Chapter:-1,subRows,subs.Length>16);
    }
    private sealed record TrackItem(int Id, string Name) { public override string ToString() => Name; }

    // Win32/WinForms owns fullscreen for the external HWND. Do not call
    // VLC's fullscreen API on an embedded child window.
    private sealed class WindowFullscreen(Form form){
        private Rectangle restoreBounds;
        private FormWindowState restoreState;
        private FormBorderStyle restoreBorder;
        internal bool Active {get;private set;}
        internal bool Toggle(){
            if(form.IsDisposed||!form.TopLevel)return false;
            if(Active){
                form.WindowState=FormWindowState.Normal;
                form.FormBorderStyle=restoreBorder;
                form.Bounds=restoreBounds;
                form.WindowState=restoreState;
                Active=false;
            }else{
                restoreState=form.WindowState;
                restoreBounds=restoreState==FormWindowState.Normal?form.Bounds:form.RestoreBounds;
                restoreBorder=form.FormBorderStyle;
                var screen=Screen.FromControl(form).Bounds;
                form.WindowState=FormWindowState.Normal;
                form.FormBorderStyle=FormBorderStyle.None;
                form.Bounds=screen;
                Active=true;
            }
            return true;
        }
    }
    private static int FullscreenSelfTest(){
        using var form=new Form{StartPosition=FormStartPosition.Manual,Bounds=new Rectangle(50,50,640,420),FormBorderStyle=FormBorderStyle.Sizable};
        form.Show();Application.DoEvents();
        var original=form.Bounds;var screen=Screen.FromControl(form).Bounds;
        var state=new WindowFullscreen(form);
        bool entered=state.Toggle()&&state.Active&&form.FormBorderStyle==FormBorderStyle.None&&form.Bounds==screen;
        bool restored=state.Toggle()&&!state.Active&&form.FormBorderStyle==FormBorderStyle.Sizable&&form.Bounds==original;
        form.Close();
        Console.WriteLine(JsonSerializer.Serialize(new{entered,restored,physicalDisplayVerified=false}));
        return entered&&restored?0:6;
    }
    private sealed class PlayerWindow : Form
    {
        private readonly MediaPlayer player;
        private readonly Media media;
        private readonly Panel video = new() { Dock = DockStyle.Fill, BackColor = Color.Black };
        private readonly TrackBar seek = new() { Dock = DockStyle.Fill, Minimum=0, Maximum=1000, TickStyle=TickStyle.None };
        private readonly Label time = new() { AutoSize=true, Text="0:00 / 0:00" };
        private readonly Label status = new() { AutoSize=true, Text="LibVLC • Native playback" };
        private readonly TrackBar volume = new() { Minimum=0,Maximum=100,Value=75,TickStyle=TickStyle.None,Width=100 };
        private readonly ComboBox audio = new() { DropDownStyle=ComboBoxStyle.DropDownList, Width=170 };
        private readonly ComboBox subtitle = new() { DropDownStyle=ComboBoxStyle.DropDownList, Width=170 };
        private readonly System.Windows.Forms.Timer timer = new() { Interval=250 };
        private bool updating, seeking, closing,ready,resumed,startupSubtitleAttached;
        private bool? startupSubtitleAccepted;
        private long startupAt,resumeTarget;
        private readonly int initialVolume;
        private readonly bool initialMuted;
        private int initialAudioAttempts,lastAudible;
        private string initialAudioState="pending";
        private readonly long resume;
        private readonly string? sidecar;
        private long lastReport;
        private readonly EmbeddedViewport? viewport;
        private readonly WindowFullscreen fullscreen;
        public PlayerWindow(MediaPlayer player, Media media, string title,long resume,string? sidecar,EmbeddedViewport? viewport,int initialVolume,bool initialMuted)
        {
            this.player=player; this.media=media;this.resume=resume;this.sidecar=sidecar;this.viewport=viewport;this.initialVolume=initialVolume;this.initialMuted=initialMuted;lastAudible=initialVolume>0?initialVolume:75;fullscreen=new WindowFullscreen(this); Text="OPSIS Native Player — "+title;
            Width=1050;Height=690;MinimumSize=new Size(650,420);
            if(viewport!=null){
                TopLevel=false;FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;MinimumSize=Size.Empty;
            }
            var transport=new FlowLayoutPanel { Dock=DockStyle.Fill, AutoScroll=true, WrapContents=true };
            Button Button(string label, Action action) { var b=new Button{Text=label,AutoSize=true}; b.Click+=(_,_)=>action(); transport.Controls.Add(b);return b; }
            Button("Play / Pause",()=>NativeCommands.Apply(new NativeCommands.Command(1,"toggle",0),player,media));
            Button("Stop",()=>player.Stop()); Button("Next frame",()=>NativeCommands.Apply(new NativeCommands.Command(1,"frame-next",0),player,media)); Button("−10 s",()=>SeekRelative(-10000));Button("+10 s",()=>SeekRelative(10000));
            transport.Controls.Add(time);
            var rate=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=75};foreach(var r in new float[]{.5f,.75f,1f,1.25f,1.5f,2f})rate.Items.Add(r);rate.SelectedItem=1f;rate.SelectedIndexChanged+=(_,_)=>{if(rate.SelectedItem is float r)player.SetRate(r);};transport.Controls.Add(rate);
            Button("Previous chapter",()=>{if(player.Chapter>0)player.Chapter--;});Button("Next chapter",()=>{if(player.Chapter+1<player.ChapterCount)player.Chapter++;});
            Button("Fullscreen",()=>fullscreen.Toggle());
            transport.Controls.Add(new Label{Text="Audio",AutoSize=true});transport.Controls.Add(audio);
            transport.Controls.Add(new Label{Text="Subtitles",AutoSize=true});transport.Controls.Add(subtitle);
            Button("Load subtitle",()=>{using var pick=new OpenFileDialog{Filter="Subtitles|*.srt;*.ass;*.ssa;*.vtt;*.sub;*.idx"};if(pick.ShowDialog(this)==DialogResult.OK &&
                SafeLocal(pick.FileName,new HashSet<string>(StringComparer.OrdinalIgnoreCase){".srt",".ass",".ssa",".vtt",".sub",".idx"}))
                status.Text=player.AddSlave(MediaSlaveType.Subtitle,new Uri(pick.FileName).AbsoluteUri,true)?"Subtitle added":"Subtitle failed";});
            Button("Sub −0.5s",()=>player.SetSpuDelay(Math.Max(-3600000000L,player.SpuDelay-500000)));
            Button("Sub +0.5s",()=>player.SetSpuDelay(Math.Min(3600000000L,player.SpuDelay+500000)));
            volume.Value=initialMuted?0:initialVolume;volume.ValueChanged+=(_,_)=>{if(!updating&&NativeCommands.Apply(new NativeCommands.Command(1,"audio-level",volume.Value),player,media)){CancelInitialAudio();if(volume.Value>0)lastAudible=volume.Value;}};transport.Controls.Add(volume);Button("Mute",()=>{if(NativeCommands.Apply(new NativeCommands.Command(1,"audio-toggle",lastAudible),player,media))CancelInitialAudio();});transport.Controls.Add(status);
            KeyPreview=true;KeyDown+=(_,e)=>{if(viewport!=null)return;if(e.KeyCode==Keys.Escape&&fullscreen.Active||e.KeyCode==Keys.F&&!e.Control&&!e.Alt&&!e.Shift){e.Handled=fullscreen.Toggle();e.SuppressKeyPress=e.Handled;}};
            var layout=new TableLayoutPanel{Dock=DockStyle.Fill,ColumnCount=1,RowCount=3};layout.RowStyles.Add(new RowStyle(SizeType.Percent,100));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,42));layout.RowStyles.Add(new RowStyle(SizeType.Absolute,100));layout.Controls.Add(video,0,0);layout.Controls.Add(seek,0,1);layout.Controls.Add(transport,0,2);
            if(viewport==null)Controls.Add(layout);
            else {layout.Controls.Remove(video);Controls.Add(video);FormClosed+=(_,_)=>layout.Dispose();}
            audio.SelectedIndexChanged+=(_,_)=>{if(!updating&&audio.SelectedItem is TrackItem t)player.SetAudioTrack(t.Id);};
            subtitle.SelectedIndexChanged+=(_,_)=>{if(!updating&&subtitle.SelectedItem is TrackItem t)player.SetSpu(t.Id);};
            seek.MouseDown+=(_,_)=>seeking=true;seek.MouseUp+=(_,_)=>{seeking=false;if(player.IsSeekable&&player.Length>0)player.Time=player.Length*seek.Value/1000;};
            seek.Scroll+=(_,_)=>{if(!seeking&&player.IsSeekable&&player.Length>0)player.Time=player.Length*seek.Value/1000;};
            timer.Tick+=(_,_)=>RefreshState();
            Shown+=(_,_)=>{if(viewport!=null&&!viewport.Attach(Handle)){HostEvent("error",0,0);Close();return;}player.Hwnd=video.Handle;NativeCommands.ApplyInitialAudio(player,initialVolume,initialMuted);if(!player.Play(media)){HostEvent("error",0,0);Close();return;}startupAt=Environment.TickCount64;timer.Start();if(Console.IsInputRedirected)Task.Run(ReadCommands);};
            FormClosing+=(_,_)=>{if(closing)return;closing=true;viewport?.Hide();timer.Stop();HostEvent("closed",player.Time,player.Length);player.Stop();};
        }
        private void ReadCommands(){
            try{
                while(true){
                    var cmd=NativeCommands.Read(Console.In);if(cmd==null){if(viewport!=null&&!IsDisposed&&IsHandleCreated)BeginInvoke(new Action(Close));return;}
                    using var handled=new ManualResetEventSlim(false);
                    if(IsDisposed||!IsHandleCreated)return;
                    BeginInvoke(new Action(()=>{try{
                        bool ok=!closing&&ready&&(cmd.Name=="viewport"?viewport!=null&&viewport.Update(cmd.Value):cmd.Name=="fullscreen-toggle"?viewport==null&&fullscreen.Toggle():NativeCommands.Apply(cmd,player,media,sidecar));
                        if(ok&&(cmd.Name=="audio-level"||cmd.Name=="audio-toggle"||cmd.Name=="volume"||cmd.Name=="mute"))CancelInitialAudio();
                        NativeCommands.Ack(cmd,ok);
                    }finally{handled.Set();}}));
                    // One command may be queued at a time; don't let stdin flood the UI.
                    handled.Wait();
                }
            }catch{}
        }
        private void SeekRelative(long delta){if(player.IsSeekable&&player.Length>0)player.Time=Math.Clamp(player.Time+delta,0,player.Length);}
        private static string Clock(long ms)=>TimeSpan.FromMilliseconds(Math.Max(0,ms)).ToString(@"hh\:mm\:ss");
        private void CancelInitialAudio(){initialAudioState="user-override";}
        private void RefreshInitialAudio(){
            if(initialAudioState!="pending"||!player.IsPlaying)return;
            // Do not repeatedly touch audio output for a video-only source.
            if(player.AudioTrack>=0&&NativeCommands.ApplyInitialAudio(player,initialVolume,initialMuted)){
                initialAudioState="verified";return;
            }
            if(++initialAudioAttempts>=12){
                initialAudioState=player.AudioTrack<0?"no-selected-track":"unconfirmed";
                // Do not keep changing output or unexpectedly unmute later.
                // A failed requested mute is visible and pauses the player.
                if(initialMuted&&player.AudioTrack>=0)player.SetPause(true);
            }
        }
        private void RefreshState()
        {
            if(closing)return;
            if(viewport!=null&&!viewport.Tick()){HostEvent("error",player.Time,player.Length);Close();return;}
            if(player.State==VLCState.Error){HostEvent("error",player.Time,player.Length);Close();return;}
            RefreshInitialAudio();
            if(!ready){
                // LibVLC can report Playing before the decoder has produced
                // anything. Do not expose transport while startup/sidecar/seek
                // can still reset the clock. Reuse the existing UI timer.
                if(Environment.TickCount64-startupAt>=15000){HostEvent("error",player.Time,player.Length);Close();return;}
                var decoded=media.Statistics;
                bool inputReady=(player.IsPlaying||player.State==VLCState.Paused)&&player.Time>=0&&(decoded.DecodedVideo>0||decoded.DecodedAudio>0);
                if(inputReady){
                    if(!startupSubtitleAttached){
                        startupSubtitleAttached=true;
                        startupSubtitleAccepted=sidecar==null||new FileInfo(sidecar).Length==0?null:player.AddSlave(MediaSlaveType.Subtitle,new Uri(sidecar).AbsoluteUri,true);
                        // Let the input process the slave before restoring time.
                        return;
                    }
                    if(!resumed){
                        if(resume>0){
                            if(!player.IsSeekable||player.Length<=0)return;
                            resumeTarget=Math.Min(resume,Math.Max(0,player.Length-500));
                            player.Time=resumeTarget;resumed=true;return;
                        }
                        resumed=true;
                    }
                    if(resume>0&&(player.Time<Math.Max(0,resumeTarget-500)||player.Time>resumeTarget+1500))return;
                    ready=true;ReportPlayer("ready",player,media,startupSubtitleAccepted,viewport==null?fullscreen.Active:null,initialAudioState);lastReport=Environment.TickCount64;
                }
            }else if(Environment.TickCount64-lastReport>=1000){lastReport=Environment.TickCount64;ReportPlayer("position",player,media,null,viewport==null?fullscreen.Active:null,initialAudioState);}
            time.Text=Clock(player.Time)+" / "+Clock(player.Length);
            seek.Enabled=player.IsSeekable&&player.Length>0;
            if(!seeking&&seek.Enabled)seek.Value=(int)Math.Clamp(player.Time*1000d/player.Length,0,1000);
            status.Text="LibVLC • "+player.State+(initialAudioState=="unconfirmed"?" • Audio state not confirmed":"");
            updating=true;
            try { if((initialAudioState=="verified"||initialAudioState=="user-override")&&player.AudioTrack>=0&&player.Volume>=0&&player.Volume<=100){volume.Value=player.Mute?0:player.Volume;if(player.Volume>0)lastAudible=player.Volume;} Fill(audio,player.AudioTrackDescription.Select(t=>new TrackItem(t.Id,t.Name??("Track "+t.Id))).ToArray(),player.AudioTrack);Fill(subtitle,player.SpuDescription.Select(t=>new TrackItem(t.Id,t.Name??("Track "+t.Id))).ToArray(),player.Spu); }
            finally {updating=false;}
        }
        private static void Fill(ComboBox box,TrackItem[] next,int selected)
        {
            if(!box.Items.Cast<TrackItem>().SequenceEqual(next)){box.Items.Clear();box.Items.AddRange(next);}
            var index=Array.FindIndex(next,t=>t.Id==selected);if(box.SelectedIndex!=index)box.SelectedIndex=index;
        }
    }
}
