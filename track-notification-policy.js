'use strict';

// Electron host admission for the existing native track notification.
// The renderer supplies the current playback identity; no timer, queue,
// extra tray or alternate popup. Submission is not proof of OS display.
function createTrackNotificationPolicy(){
  let current='', accepted=false, presenting=false;
  return {
    update({identity,playing,enabled},present){
      if(typeof identity!=='string')return false;
      if(identity!==current){current=identity;accepted=false;}
      if(!current||!playing||!enabled||accepted||presenting)return false;
      const owner=current;
      presenting=true;
      try{
        const submitted=present()===true;
        if(submitted&&current===owner)accepted=true;
        return submitted;
      }finally{presenting=false;}
    }
  };
}
module.exports={createTrackNotificationPolicy};
