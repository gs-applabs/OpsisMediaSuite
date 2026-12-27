'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {createTrackNotificationPolicy}=require('../track-notification-policy');
const state=(identity,playing=true,enabled=true)=>({identity,playing,enabled});

test('same playback identity is submitted once across pause and resume',()=>{
  const policy=createTrackNotificationPolicy();
  let calls=0;
  const show=()=>{calls++;return true;};
  assert.equal(policy.update(state('audio:1:Title'),show),true);
  assert.equal(policy.update(state('audio:1:Title',false),show),false);
  assert.equal(policy.update(state('audio:1:Title'),show),false);
  assert.equal(calls,1);
});

test('different playback owners or IDs with the same title remain distinct',()=>{
  const policy=createTrackNotificationPolicy();
  for(const key of ['audio:1:Title','audio:2:Title','video:2:Title','audio:1:Title'])
    assert.equal(policy.update(state(key),()=>true),true);
});

test('disabled and refused presentations do not consume the track',()=>{
  const policy=createTrackNotificationPolicy();
  assert.equal(policy.update(state('a',true,false),()=>{throw Error('disabled');}),false);
  assert.equal(policy.update(state('a'),()=>false),false);
  assert.throws(()=>policy.update(state('a'),()=>{throw Error('failed');}),/failed/);
  assert.equal(policy.update(state('a'),()=>true),true);
  assert.equal(policy.update(state('a'),()=>{throw Error('duplicate');}),false);
});

test('empty playback resets and nested admission cannot show twice',()=>{
  const policy=createTrackNotificationPolicy();
  assert.equal(policy.update(state('a'),()=>{
    assert.equal(policy.update(state('a'),()=>{throw Error('nested');}),false);
    return true;
  }),true);
  assert.equal(policy.update(state(''),()=>{throw Error('empty');}),false);
  assert.equal(policy.update(state('a'),()=>true),true);
});
