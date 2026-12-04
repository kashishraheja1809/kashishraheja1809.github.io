// Waving 3D robot for the contact section.
// Model: "Robot Expressive" by Quaternius (CC0), served from the three.js repo.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const BASE_TURN = -0.35; // slight three-quarter view
const MODEL_URL =
  "https://cdn.jsdelivr.net/gh/mrdoob/three.js@r170/examples/models/gltf/RobotExpressive/RobotExpressive.glb";

export async function mount(stage, { reduceMotion = false } = {}) {
  const canvas = stage.querySelector(".hello__robot");
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3560, 2.4));
  const key = new THREE.DirectionalLight(0xffffff, 2.6);
  key.position.set(3, 6, 6);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x22d3ee, 3);
  rim.position.set(-5, 4, -4);
  scene.add(rim);

  const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
  const model = gltf.scene;
  model.rotation.y = BASE_TURN;
  scene.add(model);

  // Recolour the robot's yellow body to the site's violet.
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--violet").trim() || "#a78bfa";
  model.traverse((o) => {
    if (o.isMesh && o.material && o.material.name === "Main") {
      o.material = o.material.clone();
      o.material.color.set(accent);
      o.material.roughness = 0.35;
      o.material.metalness = 0.25;
    }
  });

  // Frame the whole robot so its head rises above the ring.
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const centerY = box.min.y + size.y * 0.5;
  const dist = (size.y * 0.56) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(0, centerY + size.y * 0.06, dist);
  camera.lookAt(0, centerY + size.y * 0.02, 0);

  const mixer = new THREE.AnimationMixer(model);
  const clip = (name) => THREE.AnimationClip.findByName(gltf.animations, name);
  const idle = mixer.clipAction(clip("Idle"));
  idle.play();
  let current = idle;

  const emote = (name, { ifIdle = false } = {}) => {
    const c = clip(name);
    if (!c || (ifIdle && current !== idle)) return;
    const a = mixer.clipAction(c);
    a.reset();
    a.setLoop(THREE.LoopOnce, 1);
    a.clampWhenFinished = true;
    if (current !== a) current.crossFadeTo(a, 0.25, false);
    a.play();
    current = a;
  };
  mixer.addEventListener("finished", () => {
    idle.reset().play();
    current.crossFadeTo(idle, 0.35, false);
    current = idle;
  });

  // Head follows the cursor.
  let head = null;
  model.traverse((o) => { if (!head && o.isBone && /^Head/.test(o.name)) head = o; });
  const look = { x: 0, y: 0, tx: 0, ty: 0 };
  const parentQ = new THREE.Quaternion(), tmpQ = new THREE.Quaternion();
  const yawAxis = new THREE.Vector3(), pitchAxis = new THREE.Vector3();
  window.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * 0.3;
    look.ty = THREE.MathUtils.clamp((e.clientX - cx) / window.innerWidth, -0.5, 0.5) * 1.4;
    look.tx = THREE.MathUtils.clamp((e.clientY - cy) / window.innerHeight, -0.5, 0.5) * 0.5;
  }, { passive: true });

  const resize = () => {
    const w = stage.clientWidth, h = stage.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  new ResizeObserver(resize).observe(stage);
  resize();

  let visible = true;
  new IntersectionObserver((en) => { visible = en[0].isIntersecting; }).observe(stage);

  const clock = new THREE.Clock();
  const frame = () => {
    const dt = Math.min(clock.getDelta(), 0.05);
    mixer.update(dt);
    if (head) {
      look.x += (look.tx - look.x) * 0.08;
      look.y += (look.ty - look.y) * 0.08;
      // Turn the head around world axes (yaw, then pitch). The bone's own
      // axes are tilted, so rotating them directly makes the head roll.
      head.parent.updateWorldMatrix(true, false);
      head.parent.getWorldQuaternion(parentQ).invert();
      yawAxis.set(0, 1, 0).applyQuaternion(parentQ);
      pitchAxis.set(1, 0, 0).applyQuaternion(parentQ);
      head.quaternion
        .premultiply(tmpQ.setFromAxisAngle(yawAxis, look.y))
        .premultiply(tmpQ.setFromAxisAngle(pitchAxis, look.x));
    }
    model.rotation.y += (BASE_TURN + look.y * 0.35 - model.rotation.y) * 0.05;
    renderer.render(scene, camera);
  };

  if (reduceMotion) {
    mixer.update(0);
    renderer.render(scene, camera);
    return { wave() {}, thumbsUp() {} };
  }

  renderer.setAnimationLoop(() => {
    if (visible && !document.hidden) frame();
    else clock.getDelta();
  });

  return {
    wave: () => emote("Wave"),
    thumbsUp: (opts) => emote("ThumbsUp", opts),
  };
}
