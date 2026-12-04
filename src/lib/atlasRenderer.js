// Geometry uses indexed triangles in BodyParts3D coordinates (Z up, anterior toward -Y).
export function createAtlasRenderer(canvas, meta, vertices) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false })
  if (!gl) throw new Error('3D graphics are unavailable in this browser.')
  const program = gl.createProgram()
  const shaders = []
  const buffers = []
  function dispose() {
    buffers.forEach(buffer => gl.deleteBuffer(buffer))
    shaders.forEach(shader => gl.deleteShader(shader))
    gl.deleteProgram(program)
  }
  function shader(type, code) {
    const item = gl.createShader(type)
    shaders.push(item)
    gl.shaderSource(item, code)
    gl.compileShader(item)
    gl.attachShader(program, item)
  }
  shader(gl.VERTEX_SHADER, `
    attribute vec3 point, normal;
    uniform vec2 angles, scale;
    uniform vec3 center;
    varying float light;
    vec3 rotate(vec3 p) {
      float c=cos(angles.x), s=sin(angles.x);
      vec3 q=vec3(c*p.x-s*p.y,p.z,s*p.x+c*p.y);
      return vec3(q.x,q.y*cos(angles.y)-q.z*sin(angles.y),q.z*cos(angles.y)+q.y*sin(angles.y));
    }
    void main() {
      vec3 p=rotate(point-center);
      gl_Position=vec4(p.xy*scale,p.z/2500.,1.);
      light=.40+.60*max(0.,dot(rotate(normal),normalize(vec3(-.4,.6,-1.))));
    }`)
  shader(gl.FRAGMENT_SHADER, `
    precision mediump float;
    varying float light;
    uniform vec3 color;
    uniform bool picking;
    void main(){gl_FragColor=vec4(picking?color:color*light,1.);}`)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    dispose()
    throw new Error('The 3D model could not be displayed.')
  }
  gl.useProgram(program)
  const vertexBytes = meta.vertexCounts.reduce((sum,n)=>sum+n,0)*12
  const buffer = gl.createBuffer()
  const indices = gl.createBuffer()
  buffers.push(buffer, indices)
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(vertices.buffer,0,vertexBytes), gl.STATIC_DRAW)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(vertices.buffer,vertexBytes), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program,'point')
  const direction = gl.getAttribLocation(program,'normal')
  gl.enableVertexAttribArray(position)
  gl.enableVertexAttribArray(direction)
  const loc=Object.fromEntries(['angles','scale','center','color','picking'].map(name=>[name,gl.getUniformLocation(program,name)]))
  const [low,high]=meta.bounds
  const center = low.map((n,i)=>(n+high[i])/2)
  const extents = new Map()
  function framing(group) {
    if (!group) return [center, high[2]-low[2]]
    if (!extents.has(group)) {
      const groupIndex = meta.groups.indexOf(group)
      const offset = meta.vertexCounts.slice(0, groupIndex).reduce((sum,n)=>sum+n,0)*6
      const end = offset + meta.vertexCounts[groupIndex]*6
      const min = [Infinity,Infinity,Infinity], max = [-Infinity,-Infinity,-Infinity]
      for (let i = offset; i < end; i += 6) {
        for (let axis = 0; axis < 3; axis++) {
          min[axis] = Math.min(min[axis], vertices[i+axis])
          max[axis] = Math.max(max[axis], vertices[i+axis])
        }
      }
      extents.set(group, [min.map((n,i)=>(n+max[i])/2), Math.max(...max.map((n,i)=>n-min[i]))])
    }
    return extents.get(group)
  }
  gl.enable(gl.DEPTH_TEST)
  gl.disable(gl.DITHER)
  function draw(view, { skeleton, primary, secondary, focused, isolated }, picking=false) {
    const rect=canvas.getBoundingClientRect()
    const ratio=Math.min(devicePixelRatio,2)
    const w=Math.max(1,Math.round(rect.width*ratio)), h=Math.max(1,Math.round(rect.height*ratio))
    if(canvas.width!==w || canvas.height!==h){ canvas.width=w; canvas.height=h }
    gl.viewport(0,0,w,h)
    gl.clearColor(...(picking?[0,0,0,1]:[.047,.063,.063,1]))
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
    gl.uniform2f(loc.angles,view.yaw,view.pitch)
    const [target, extent] = framing(isolated)
    gl.uniform3fv(loc.center, target)
    const scale=1.86*view.zoom/extent
    gl.uniform2f(loc.scale,scale*h/w,scale)
    gl.uniform1i(loc.picking,picking)
    let start=0, base=0
    meta.groups.forEach((group,i)=>{
      const bone = group === 'bones' || group === 'axial'
      if ((isolated ? group === isolated : !skeleton || bone)) {
        let color = [.75,.77,.77]
        if (picking) color = [(i+1)/255,0,0]
        else if (bone) color = skeleton ? [.86,.84,.77] : [.54,.55,.55]
        else if (primary.includes(group)) color = focused && focused !== group ? [.82,.40,.35] : [1,.38,.33]
        else if (secondary.includes(group)) color = focused === group ? [1,.74,.32] : [.93,.55,.24]
        gl.uniform3fv(loc.color,color)
        gl.vertexAttribPointer(position,3,gl.SHORT,false,12,base)
        gl.vertexAttribPointer(direction,3,gl.SHORT,true,12,base+6)
        gl.drawElements(gl.TRIANGLES,meta.counts[i],gl.UNSIGNED_SHORT,start*2)
      }
      base+=meta.vertexCounts[i]*12
      start+=meta.counts[i]
    })
  }
  function pick(x,y,view,selected) {
    draw(view,selected,true)
    const rect=canvas.getBoundingClientRect(), pixel=new Uint8Array(4)
    gl.readPixels(Math.floor((x-rect.left)*canvas.width/rect.width),canvas.height-1-Math.floor((y-rect.top)*canvas.height/rect.height),1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    draw(view,selected)
    return meta.groups[pixel[0]-1]
  }
  return {draw,pick,dispose}
}
