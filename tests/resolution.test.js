import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BattleResolution} from '../src/battle/resolution.js';

function display(maximum=2) {
  let now=0;
  const panel=new BattleResolution();
  const draw=(ms,moving=true,mode='auto')=>panel.sample(now+=ms,moving,maximum,mode);
  draw(0);
  function windowAt(interval) {
    let ratio;
    for(let i=0;i<1250;i+=interval) ratio=draw(interval);
    return ratio;
  }
  return {draw,windowAt};
}

test('one slow frame, a background tab and a 30 Hz display leave detail intact',()=>{
  const d=display();
  assert.equal(d.draw(180),2);
  assert.equal(d.windowAt(16),2);
  assert.equal(d.draw(10000),2);
  assert.equal(d.windowAt(33),2);
  assert.equal(d.windowAt(33),2);
});

test('sustained pressure steps down twice, and each recovery needs three quick windows',()=>{
  const d=display();
  assert.equal(d.windowAt(50),1.5);
  assert.equal(d.windowAt(50),1.25);
  assert.equal(d.windowAt(100),1.25);
  assert.equal(d.windowAt(16),1.25);
  assert.equal(d.windowAt(16),1.25);
  assert.equal(d.windowAt(33),1.25);
  for(const expected of [1.25,1.25,1.5,1.5,1.5,2]) assert.equal(d.windowAt(16),expected);
});

test('full detail returns on pause and the previous running limit resumes without counting time away',()=>{
  const d=display();
  assert.equal(d.windowAt(85),1.25);
  assert.equal(d.draw(16,false),2);
  assert.equal(d.draw(90,false),2);
  assert.equal(d.draw(20000),1.25);
  assert.equal(d.draw(16,true,'high'),2);
  assert.equal(d.draw(16),2);
  assert.equal(d.draw(16,true,'smooth'),1.25);
  assert.equal(d.draw(16,false,'smooth'),2);
});

test('no setting supersamples a low density device or exceeds a fractional density cap',()=>{
  for(const maximum of [.8,1,1.2,1.25,1.4,1.5,1.75,2]) {
    const d=display(maximum);
    for(const ms of [16,65,80,95,16,16,16,16,16,16,16]) {
      const ratio=d.windowAt(ms);
      assert.ok(ratio<=maximum && ratio>=Math.min(maximum,1.25));
    }
    assert.equal(d.draw(16,true,'smooth'),Math.min(maximum,1.25));
    assert.equal(d.draw(16,false),maximum);
  }
});
