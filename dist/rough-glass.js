import * as THREE from './vendor/three.module.js';

// Screen-space approximation of rough transmission, inspired by Substrate rough
// refraction and HDRP's blurred scene-colour pyramid. No brightness/grain overlay.
// Filtering happens in linear HDR; tone mapping and sRGB conversion happen once.
export function createRoughGlass(renderer,camera){
 const size=new THREE.Vector2();
 const sceneTarget=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:true,samples:2});
 sceneTarget.depthTexture=new THREE.DepthTexture(1,1,THREE.UnsignedIntType);
 const levels=[0,1].map(()=>new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,depthBuffer:false}));
 const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
 const filterUniforms={uSource:{value:null},uTexel:{value:new THREE.Vector2()}};
 const filter=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,uniforms:filterUniforms,vertexShader:vertex,fragmentShader:`
 uniform sampler2D uSource;uniform vec2 uTexel;varying vec2 vUv;
 void main(){
  // Symmetric, energy-preserving low-pass before downsampling each pyramid level.
  vec2 d=uTexel*.75;vec3 c=texture2D(uSource,vUv).rgb*4.;
  c+=texture2D(uSource,vUv+vec2(-d.x,-d.y)).rgb;
  c+=texture2D(uSource,vUv+vec2( d.x,-d.y)).rgb;
  c+=texture2D(uSource,vUv+vec2(-d.x, d.y)).rgb;
  c+=texture2D(uSource,vUv+vec2( d.x, d.y)).rgb;
  gl_FragColor=vec4(c*.125,1.);
 }`});
 const uniforms={uSharp:{value:sceneTarget.texture},uFine:{value:levels[0].texture},uWide:{value:levels[1].texture},uDepth:{value:sceneTarget.depthTexture},uResolution:{value:new THREE.Vector2()},uNear:{value:camera.near},uFar:{value:camera.far},uRoughness:{value:.27},uPixelRatio:{value:1}};
 const glass=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms,vertexShader:vertex,fragmentShader:`
 uniform sampler2D uSharp,uFine,uWide,uDepth;
 uniform vec2 uResolution;uniform float uNear,uFar,uRoughness,uPixelRatio;
 varying vec2 vUv;
 float viewDepth(float d){return uNear*uFar/(uFar-d*(uFar-uNear));}
 void main(){
  vec2 pixel=vUv*uResolution/uPixelRatio;
  // Fixed, subpixel surface-normal variation only redirects background light.
  // It never adds noise to colour, and cannot stain a uniform sky or grey field.
  vec2 microNormal=vec2(
    sin(pixel.x*1.43+sin(pixel.y*1.11))*.6+sin(pixel.y*2.17)*.4,
    sin(pixel.y*1.61+sin(pixel.x*1.23))*.6+sin(pixel.x*2.03)*.4);
  vec2 uv=clamp(vUv+microNormal*(.11*uPixelRatio)/uResolution,vec2(.001),vec2(.999));
  float depth=viewDepth(texture2D(uDepth,vUv).r);
  // Greater separation behind the pane broadens the transmission lobe gently.
  // This bounded approximation preserves the small boat and distant hut details.
  float distanceSpread=smoothstep(24.,140.,depth);
  float roughness=clamp(uRoughness,0.,1.);
  float fineWeight=roughness*(1.25+.55*distanceSpread);
  float wideWeight=roughness*roughness*(.30+.30*distanceSpread);
  vec3 sharp=texture2D(uSharp,uv).rgb;
  vec3 fine=texture2D(uFine,uv).rgb;
  vec3 wide=texture2D(uWide,uv).rgb;
  // Convex weights: highlights spread into neighbours without an additive glow,
  // artificial veil, dark speckles, animated dithering, or dirty low-frequency noise.
  vec3 color=mix(mix(sharp,fine,clamp(fineWeight,0.,1.)),wide,clamp(wideWeight,0.,1.));
  gl_FragColor=vec4(color,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`});
 const quadScene=new THREE.Scene(),quadCamera=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
 const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2),filter);quad.frustumCulled=false;quadScene.add(quad);
 function resize(){
  renderer.getDrawingBufferSize(size);sceneTarget.setSize(size.x,size.y);
  levels.forEach((target,i)=>target.setSize(Math.max(1,Math.ceil(size.x/2**(i+1))),Math.max(1,Math.ceil(size.y/2**(i+1)))));
  uniforms.uResolution.value.copy(size);uniforms.uPixelRatio.value=renderer.getPixelRatio();
  uniforms.uRoughness.value=innerWidth<650?.24:.27;
 }
 function render(scene){
  renderer.setRenderTarget(sceneTarget);renderer.clear();renderer.render(scene,camera);
  quad.material=filter;let input=sceneTarget;
  for(const target of levels){
   filterUniforms.uSource.value=input.texture;filterUniforms.uTexel.value.set(1/input.width,1/input.height);
   renderer.setRenderTarget(target);renderer.render(quadScene,quadCamera);input=target;
  }
  quad.material=glass;renderer.setRenderTarget(null);renderer.render(quadScene,quadCamera);
 }
 function dispose(){sceneTarget.dispose();levels.forEach(t=>t.dispose());filter.dispose();glass.dispose();quad.geometry.dispose();}
 return {render,resize,dispose};
}
