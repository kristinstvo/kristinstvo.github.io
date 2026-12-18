import * as T from './three/three.module.min.js';
import { RoundedBoxGeometry } from './three/RoundedBoxGeometry.js';

const turn = Math.PI * 2;
const front = Math.PI / 2;

function surface(width, height, paint) {
  const image = document.createElement('canvas');
  image.width = width;
  image.height = height;
  paint(image.getContext('2d'), width, height);
  return image;
}

function texture(image) {
  const map = new T.CanvasTexture(image);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Studio light strips reflected by the metal, screen and curved glass.
function softboxes() {
  const sides = ['#999','#666','#fff','#252526','#bcbcbc','#777'].map((tone, i) =>
    surface(128, 128, ctx => {
      const g = ctx.createLinearGradient(0, 0, 12, 128);
      g.addColorStop(0, tone);
      g.addColorStop(.55, '#17171b');
      g.addColorStop(1, tone);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
      if (i === 3) return;
      ctx.fillStyle = '#fff';
      ctx.fillRect(14, 12, 26, 90);
      ctx.fillRect(92, 4, 7, 114);
    }));
  const env = new T.CubeTexture(sides);
  env.colorSpace = T.SRGBColorSpace;
  env.needsUpdate = true;
  return env;
}

function engraving(text, color) {
  return texture(surface(512, 96, ctx => {
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, 52, 508);
  }));
}

function dialFace(labels) {
  return texture(surface(256, 256, ctx => {
    ctx.translate(128, 128);
    ctx.fillStyle = '#c5c5c6';
    ctx.fillRect(-128, -128, 256, 256);
    ctx.textAlign = 'center';
    ctx.font = 'bold 21px Arial';
    for (const label of labels) {
      ctx.fillStyle = label === 'A' ? '#bc2715' : '#151515';
      ctx.fillText(label, 0, -91, 40);
      ctx.fillRect(-2, -122, 4, 10);
      ctx.rotate(turn / labels.length);
    }
  }));
}

function lensFace() {
  return texture(surface(768, 768, ctx => {
    ctx.translate(384, 384);
    const glass = ctx.createRadialGradient(0, 0, 0, 0, 0, 384);
    for (const [r, color] of [[0,'#222c30'],[.13,'#07090c'],[.16,'#273233'],[.21,'#08090a'],
      [.38,'#131f22'],[.53,'#263238'],[.62,'#050508'],[.7,'#151518'],[.73,'#08090a'],
      [.76,'#38383a'],[.78,'#111114'],[.93,'#121214'],[.95,'#505053'],[.96,'#111114'],[1,'#333']]) {
      glass.addColorStop(r, color);
    }
    ctx.fillStyle = glass;
    ctx.fillRect(-384, -384, 768, 768);
    ctx.strokeStyle = '#ffffff35';
    ctx.lineWidth = 3;
    for (const r of [54, 118, 173, 221, 273, 314, 372]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, turn);
      ctx.stroke();
    }
    ctx.font = 'bold 33px Arial';
    ctx.textAlign = 'center';
    function inscription(text, step, radius) {
      ctx.save();
      ctx.rotate(-step * (text.length - 1) / 2);
      for (const char of text) {
        ctx.fillStyle = char === 'X' ? '#e3794f' : '#f4f4f3';
        ctx.fillText(char, 0, -radius);
        ctx.rotate(step);
      }
      ctx.restore();
    }
    inscription('FUJINON ASPHERICAL LENS', .102, 316);
    inscription('Ø58  18-55mm  1:2.8-4 R LM OIS   XF', -.084, -342);
  }));
}

// Dimensions in millimetres. The lens faces +Z and the top plate faces +Y.
function buildBody() {
  const body = new T.Group();
  const env = softboxes();
  const finish = (color, shine = 18, reflection = 0) => new T.MeshPhongMaterial({
    color, shininess: shine, specular: 0x28282a,
    envMap: reflection ? env : null, reflectivity: reflection, combine: T.MixOperation
  });
  const silver = finish(0xbdbec1, 38, .27);
  const edge = finish(0x85868a, 45, .32);
  const rubber = finish(0x151517);
  const metal = finish(0x242426, 44, .065);
  const black = finish(0x080809, 30);
  const leather = finish(0x202023, 12);
  const grain = texture(surface(384, 192, (ctx, w, h) => {
    ctx.fillStyle = '#ccc';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 18000; i++) {
      ctx.fillStyle = Math.random() < .5 ? '#666' : '#fff';
      ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  }));
  leather.map = leather.bumpMap = grain;
  leather.bumpScale = .18;

  function mesh(geometry, material, x, y, z, rx = 0, ry = 0) {
    const part = new T.Mesh(geometry, material);
    part.position.set(x, y, z);
    part.rotation.set(rx, ry, 0);
    body.add(part);
    return part;
  }
  function box(w, h, d, radius, mat, x, y, z) {
    return mesh(new RoundedBoxGeometry(w, h, d, 2, radius), mat, x, y, z);
  }
  function cylinder(r, length, mat, x, y, z, rx = front) {
    return mesh(new T.CylinderGeometry(r, r, length, r > 15 ? 80 : 40), mat, x, y, z, rx);
  }
  function ring(r, wire, mat, x, y, z) {
    return mesh(new T.TorusGeometry(r, wire, 8, 72), mat, x, y, z);
  }
  function face(radius, map, x, y, z, rx = 0) {
    mesh(new T.CircleGeometry(radius, 80), new T.MeshBasicMaterial({map}), x, y, z, rx);
  }
  function label(text, width, height, x, y, z, color = '#151516') {
    const ink = new T.MeshBasicMaterial({map: engraving(text, color), transparent: true, depthWrite: false});
    mesh(new T.PlaneGeometry(width, height), ink, x, y, z, 0, z < 0 ? Math.PI : 0);
  }
  // The fine vertical grooves run around the rim, leaving the flat caps smooth.
  function knurl(r, length, x, y, z, bright, rx = front) {
    const map = texture(surface(512, 8, ctx => {
      ctx.fillStyle = bright ? '#ddd' : '#303033';
      ctx.fillRect(0, 0, 512, 8);
      for (let i = 0; i < 512; i += 4) {
        ctx.fillStyle = bright ? '#606064' : '#080809';
        ctx.fillRect(i, 0, 2, 8);
      }
    }));
    const mat = finish(0xffffff, 28);
    mat.map = map;
    mesh(new T.CylinderGeometry(r, r, length, 80, 1, true), mat, x, y, z, rx);
  }

  // Leatherette shell, grip, base, shoulder plates and strap lugs.
  box(118, 57, 32, 5, leather, 0, -6, 0);
  box(117.8, 4.5, 32, 2, silver, 0, -33.8, 0);
  box(118, 18.4, 32, 3, silver, 0, 26.2, 0);
  box(117, 1, 31, .48, black, 0, 17.4, 0);
  box(21, 49.5, 18, 8, leather, -48.3, -7, 12.3);
  box(20, 4, 13, 2, silver, -48, -34, 14);
  for (const side of [-1,1]) {
    ring(2.8, 1.2, silver, 60 * side, 21.8, 0);
    box(2.2, 39, 21, 1, rubber, 58 * side, -5, 0);
    box(2.4, 37, 19, 1, leather, 58 * side, -5, 0);
  }
  box(13, 4.8, 4, 1.2, black, -35, 25, 15);
  cylinder(6, 3.5, edge, -35, 25, 12, 0);
  knurl(6.15, 3.3, -35, 25, 12, true, 0);
  cylinder(2.7, 1.2, black, -21, 25, 16);
  cylinder(1.7, 1.4, finish(0x74743d), -21, 25, 16);
  cylinder(6.8, 2, rubber, 44, -21, 16);
  cylinder(5, 2, metal, 44, -21, 17);
  box(1.1, 3.8, 1, .3, silver, 44, -18, 18);
  label('X-T20', 19, 4.6, 42, 25.5, 16.2);

  // Raised viewfinder with the sloping flash housing and hot shoe.
  const hood = new T.Shape();
  hood.moveTo(-17, 18);
  for (const [x,y] of [[-14,35],[-5,46],[19,46],[28,35],[31,18]]) hood.lineTo(x,y);
  hood.closePath();
  mesh(new T.ExtrudeGeometry(hood, {depth: 35, bevelSize: .8, bevelThickness: .8, bevelSegments: 3}),
    silver, 0, 0, -17);
  box(44, 1, 1, .35, edge, 7, 34.6, 18.7);
  box(46, 1.1, 1, .35, black, 7, 26.5, 18.7);
  label('FUJIFILM', 26.5, 7.3, 7, 30.4, 19);
  box(18, 1.7, 17, .6, black, 7, 47, -7);
  for (const x of [-2, 16]) box(3, 2, 17, .4, silver, x, 47.6, -7);
  box(13, .4, 14, .1, edge, 7, 48, -7);

  for (const [x, z, r, y, labels] of [
    [41, 0, 9.5, 39, ['S','CL','CH','BKT','ADV','P','S','M']],
    [-23, -1, 9.7, 39, ['A','4000','2000','1000','500','250','125','60','30','15','8','4','2','1','T','B']],
    [-49, -6, 8, 36.8, ['C','+3','+2','+1','0','-1','-2','-3']]
  ]) {
    cylinder(r, 3, black, x, 35, z, 0);
    cylinder(r, 5, silver, x, y, z, 0);
    knurl(r + .1, 4.6, x, y, z, true, 0);
    face(r, dialFace(labels), x, y + 2.55, z, -front);
  }
  cylinder(6.3, 3.2, edge, -38, 36, 8, 0);
  cylinder(4.5, 3.1, silver, -38, 38, 8, 0);
  cylinder(1.45, .55, black, -38, 39.5, 8, 0);

  // XF 18–55 mm, from the bayonet to the front element.
  const x = 7, y = -7;
  for (const [start, end, radius, mat, ridges] of [
    [15, 20, 28.8, silver], [20, 22, 28, black], [22, 28, 30.6, metal],
    [28, 36, 31.6, rubber, true], [36, 40, 31.8, metal], [40, 44, 32, black],
    [44, 62, 32.4, rubber, true], [62, 65, 32.5, metal], [65, 73, 31.9, black],
    [73, 84, 32.1, rubber, true], [84, 87, 32.3, metal], [87, 88, 31, black]
  ]) {
    const z = (start + end) / 2;
    cylinder(radius, end - start, mat, x, y, z);
    if (ridges) knurl(radius + .15, end - start - .6, x, y, z, false);
  }
  ring(30.6, .45, edge, x, y, 23);
  ring(31, .5, edge, x, y, 87.5);
  face(30.6, lensFace(), x, y, 88.1);
  const glass = new T.MeshPhongMaterial({
    color: 0x0a1012, specular: 0xaaaabb, shininess: 48, transparent: true,
    opacity: .21, envMap: env, reflectivity: .65, combine: T.AddOperation
  });
  const element = mesh(new T.SphereGeometry(22, 48, 20), glass, x, y, 88);
  element.scale.z = .19;
  const numbers = texture(surface(1024, 64, ctx => {
    ctx.font = 'bold 35px Arial';
    ctx.fillStyle = 'white';
    ctx.fillText('18     23     35     55', 390, 46);
  }));
  mesh(new T.CylinderGeometry(32.2, 32.2, 4, 80, 1, true),
    new T.MeshBasicMaterial({map: numbers, transparent: true, depthWrite: false}), x, y, 42, front);
  box(2, 2, 3, .4, silver, x, 24.6, 38);

  // Tilting LCD, rubber eyecup and rear controls. Left/right are reversed from behind.
  box(82, 54, 5.5, 1.8, black, 10.5, -9.3, -17.6);
  box(79, 51, 1.3, .6, metal, 10.5, -9.3, -20.4);
  const lcd = finish(0x12151b, 55, .058);
  box(68, 44, 1, .5, lcd, 10.5, -9.3, -21);
  box(40, 20, 5, 3, rubber, 7, 27.5, -18.4);
  cylinder(12.8, 4, rubber, 7, 28, -22);
  ring(11.7, 1.2, metal, 7, 28, -24);
  cylinder(8.4, .5, black, 7, 28, -24.1);
  box(10, 7, 1, .45, lcd, 7, 28, -24.4);
  box(18, 21, 7, 3, leather, -49, 6, -16);
  box(14, 5, 3, 1, black, -34, 25, -15.5);
  cylinder(6, 3.3, edge, -34, 25, -12, 0);
  knurl(6.1, 3.3, -34, 25, -12, true, 0);
  for (const [bx, by, glyph] of [[47,25,'DEL'],[36,25,'▶'],[-21,25,'AE-L'],[-48,25,'AF-L'],[-36,-2,'Q'],[-36,-29,'DISP']]) {
    const light = by > 20;
    cylinder(3.4, 3, black, bx, by, -16);
    cylinder(2.95, 1, light ? silver : metal, bx, by, -17.4);
    label(glyph, 4.7, 2.3, bx, by, -18, light ? '#111' : '#eee');
  }
  cylinder(10.4, 3, black, -43, -15, -16.5);
  ring(7.4, 2.25, metal, -43, -15, -18);
  for (const angle of [Math.PI / 4, -Math.PI / 4]) {
    box(1, 19, 1.3, .35, black, -43, -15, -19.65).rotation.z = angle;
  }
  cylinder(4.8, 4, metal, -43, -15, -19);
  label('MENU', 7, 2.6, -43, -14, -21.1, '#eee');
  label('OK', 7, 2.6, -43, -16.5, -21.1, '#eee');
  box(30, 1, 22, .4, edge, -39, -36, 0);
  cylinder(4.2, 1, black, 7, -36, 0, 0);
  cylinder(2.7, 1.1, edge, 7, -36, 0, 0);
  return body;
}

export function createCamera(canvas) {
  const renderer = new T.WebGLRenderer({canvas, alpha: true, antialias: true});
  const scene = new T.Scene();
  const view = new T.OrthographicCamera(-90, 90, 67.5, -67.5, 1, 550);
  view.position.z = 290;
  const turntable = new T.Group();
  const model = buildBody();
  model.position.set(0, -3, -17);
  turntable.add(model);
  scene.add(turntable, new T.HemisphereLight(0xffffff, 0xe2e2ec, 1.36));
  for (const [x,y,z,power] of [[-4,7,4,1.9],[4,3,-5,2.6],[3,1,5,.65]]) {
    const light = new T.DirectionalLight(0xffffff, power);
    light.position.set(x,y,z);
    scene.add(light);
  }

  function resize() {
    const width = Math.min(1152, Math.round(canvas.clientWidth * Math.min(2.5, devicePixelRatio)));
    renderer.setSize(width, Math.round(width * .75), false);
  }

  function draw(yaw, tilt) {
    // Project the body height and lens reach onto the vertical axis, reserving
    // space for the lines of text just above and below the viewer.
    const extent = 43 * Math.cos(tilt) + 76 * Math.abs(Math.sin(tilt));
    turntable.scale.setScalar(Math.min(1, 59 / extent));
    turntable.rotation.set(tilt, yaw, 0);
    renderer.render(scene, view);
  }
  return {draw, resize};
}
