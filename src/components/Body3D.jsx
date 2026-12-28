// Corpo em 3D (modelo anatômico CC BY-SA 4.0, ver /creditos): gira sozinho, arrastar para os lados gira,
// tocar num músculo seleciona. Carregado sob demanda (Three.js + 1,9 MB do modelo, guardado após a 1ª vez).
import { useEffect, useRef, useState } from 'react'
import { AmbientLight, Box3, Color, DirectionalLight, HemisphereLight, PerspectiveCamera, Raycaster, Scene, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export const MODEL_URL = '/anatomia/atleta.glb'

export default function Body3D({ colors, neutral, selected, onSelect, onError }) {
  const box = useRef(null)
  const api = useRef(null)
  const [ready, setReady] = useState(false)
  const sel = useRef(onSelect)
  sel.current = onSelect

  useEffect(() => {
    const el = box.current
    let alive = true
    let raf = 0
    let visible = true
    const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.outputColorSpace = SRGBColorSpace
    el.appendChild(renderer.domElement)
    const scene = new Scene()
    scene.add(new HemisphereLight(0xffffff, 0x444455, 1.6), new AmbientLight(0xffffff, 0.35))
    const key = new DirectionalLight(0xffffff, 1.6); key.position.set(1.5, 2.5, 3); scene.add(key)
    const rim = new DirectionalLight(0xffffff, 0.9); rim.position.set(-2, 1.5, -3); scene.add(rim)
    const camera = new PerspectiveCamera(30, 1, 0.05, 50)
    const controls = new OrbitControls(camera, renderer.domElement)
    Object.assign(controls, { enableZoom: false, enablePan: false, enableDamping: true, dampingFactor: 0.08, rotateSpeed: 0.8, minPolarAngle: Math.PI / 2 - 0.35, maxPolarAngle: Math.PI / 2 + 0.2 })
    controls.autoRotate = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    controls.autoRotateSpeed = 1.4
    controls.addEventListener('start', () => { controls.autoRotate = false })
    renderer.domElement.style.touchAction = 'pan-y' // rolar a página na vertical continua funcionando

    const size = () => {
      const w = el.clientWidth || 300
      const h = el.clientHeight || 360
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
      camera.aspect = w / h
      camera.updateProjectionMatrix()
    }
    size()
    const ro = new ResizeObserver(size); ro.observe(el)
    const loop = () => { raf = 0; if (!alive || !visible) return; controls.update(); renderer.render(scene, camera); raf = requestAnimationFrame(loop) }
    const start = () => { if (!raf && alive && visible) raf = requestAnimationFrame(loop) }
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && !document.hidden; start() }); io.observe(el)

    // tocar (sem arrastar) seleciona o grupo muscular pelo nome do material
    const ray = new Raycaster(); const p = new Vector2(); let down = null
    const onDown = (e) => { down = [e.clientX, e.clientY] }
    const onUp = (e) => {
      if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6 || !api.current) return
      const r = renderer.domElement.getBoundingClientRect()
      p.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
      ray.setFromCamera(p, camera)
      const hit = ray.intersectObject(api.current.root, true)[0]
      sel.current?.(hit?.object?.material?.name ?? null)
    }
    renderer.domElement.addEventListener('pointerdown', onDown)
    renderer.domElement.addEventListener('pointerup', onUp)

    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    loader.load(MODEL_URL, (gltf) => {
      if (!alive) return
      const root = gltf.scene
      const mats = new Map()
      root.traverse((o) => { if (o.isMesh) { const m = o.material; if (!mats.has(m.name)) mats.set(m.name, []); if (!mats.get(m.name).includes(m)) mats.get(m.name).push(m) } })
      const b = new Box3().setFromObject(root); const c = b.getCenter(new Vector3()); const s = b.getSize(new Vector3())
      root.position.sub(c)
      scene.add(root)
      const dist = (s.y / 2) / Math.tan((camera.fov * Math.PI) / 360) * 1.12
      camera.position.set(0, 0, dist)
      controls.target.set(0, 0, 0)
      controls.update()
      api.current = { root, mats }
      setReady(true)
      start()
    }, undefined, (err) => { if (alive) onError?.(err) })

    return () => {
      alive = false
      cancelAnimationFrame(raf)
      ro.disconnect(); io.disconnect(); controls.dispose()
      api.current?.root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose() } })
      renderer.dispose()
      renderer.domElement.remove()
      api.current = null
    }
  }, [])

  // cores pelo estado de cada grupo; o selecionado ganha brilho
  useEffect(() => {
    if (!ready || !api.current) return
    for (const [name, list] of api.current.mats) {
      const col = new Color(colors[name] ?? neutral)
      for (const m of list) {
        m.color.copy(col)
        if (m.emissive) m.emissive.set(name === selected ? col : 0x000000)
        if ('emissiveIntensity' in m) m.emissiveIntensity = name === selected ? 0.45 : 0
      }
    }
  }, [ready, colors, neutral, selected])

  return (
    <div ref={box} className="body3d" data-testid="body-3d" data-ready={ready ? '1' : '0'}>
      {!ready && <div className="body3d-wait muted small">Carregando o corpo em 3D…</div>}
    </div>
  )
}
