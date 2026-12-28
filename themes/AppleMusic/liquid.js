// Render in artwork space. Native orpheus:// covers can be drawn, but CEF
// doesn't always allow pixel reads or uploading them to a WebGL texture.
function createAppleLiquid(doc, fog, layers, blur) {
  const make = () => doc.createElement('canvas').getContext('2d', {alpha:false});
  const scene=make(), warped=make(), output=make();
  if(!scene||!warped||!output)return null;
  const view=output.canvas;
  view.className='liquid';
  view.setAttribute('aria-hidden','true');
  const extent=144, pad=18;
  let w=0,h=0,span=0,radius=0,frame=0,previous=0,phase=0,interval=50,slow=0;

  function layer(texture,x,y,size,angle){
    const c=Math.cos(angle),s=Math.sin(angle);
    scene.setTransform(c,s,-s,c,x,y);
    scene.drawImage(texture,-size/2,-size/2,size,size);
  }

  // Approximate a smooth radial twist with nested discs. Each disc samples the
  // original surface, never its predecessor. The small final blur joins the rings.
  function twist(from,to,x,y,r,angle){
    to.setTransform(1,0,0,1,0,0);
    to.drawImage(from.canvas,0,0);
    for(let i=12;i>0;i--){
      const fraction=i/13, size=r*fraction;
      to.save();
      to.translate(x,y);
      to.beginPath();
      to.arc(0,0,size,0,Math.PI*2);
      to.clip();
      to.rotate(angle*(1-fraction)*(1-fraction));
      to.drawImage(from.canvas,-x,-y);
      to.restore();
    }
  }

  function draw(){
    const t=phase, cx=pad+w/2, cy=pad+h/2;
    const a=Math.sin(t*.23), b=Math.cos(t*.19+.7);
    // Two broad counter-rotating fields and two independent travelling details.
    layer(layers[0],cx,cy,span,.36+t*.085);
    layer(layers[2],cx-w*.13*a,cy+h*.14*b,extent*1.14,1.4-t*.14);
    layer(layers[1],cx+w*.36*Math.cos(t*.215+2.5),cy+h*.38*Math.sin(t*.27+.64),extent*.78,t*.25-.7);
    layer(layers[2],cx+w*.39*Math.cos(t*.26-.52),cy+h*.44*Math.sin(t*.21-1),extent*.56,2-t*.31);
    twist(scene,warped,cx-w*(.19+.12*b),cy+h*.24*a,radius,4.3+1.5*Math.sin(t*.26));
    twist(warped,scene,cx+w*(.17+.13*a),cy-h*.27*b,radius*.92,-4.8+1.55*Math.cos(t*.22+1.2));
    // Keep the filter on a tiny padded surface, independent of screen DPI.
    output.drawImage(scene.canvas,-pad,-pad);
  }

  function resize(width,height){
    const scale=extent/Math.max(width,height);
    const x=Math.max(48,Math.round(width*scale)),y=Math.max(48,Math.round(height*scale));
    if(x===w&&y===h)return;
    w=view.width=x; h=view.height=y;
    for(const ctx of [scene,warped]){
      ctx.canvas.width=w+2*pad;
      ctx.canvas.height=h+2*pad;
    }
    span=Math.ceil(Math.hypot(w+2*pad,h+2*pad))+2;
    radius=Math.min(w,h)*.78;
    output.filter='blur('+(2.1+blur*.036)+'px)';
    draw();
  }

  function tick(now){
    frame=requestAnimationFrame(tick);
    const dt=now-previous;
    if(dt<interval-1)return;
    previous=now;
    phase+=Math.min(dt,125)/1000;
    const start=performance.now();
    draw();
    // Back off on software-rendered clients without changing the flow speed.
    const late=performance.now()-start>3||dt>interval+35;
    if(interval===50){
      slow=Math.max(0,slow+(late?2:-1));
      if(slow>=8){interval=100;slow=0;}
    }else{
      slow=late?0:slow+1;
      if(slow>=60){interval=50;slow=0;}
    }
  }
  function run(active){
    if(active&&!frame){
      previous=performance.now();
      frame=requestAnimationFrame(tick);
    }else if(!active&&frame){
      cancelAnimationFrame(frame);
      frame=0;
    }
  }

  fog.append(view);
  fog.classList.add('liquid-ready');
  return {resize,run};
}
