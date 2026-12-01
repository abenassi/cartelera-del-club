import { firebaseConfig } from './config.js';

const $ = (id) => document.getElementById(id);
const lista = $('actividades');
const aviso = $('aviso');

const DEMO = [
  { id: 'd1', titulo: 'Taller: tu primera aplicación', fecha: '2027-01-16T17:00', lugar: 'Salón del club', descripcion: 'Traé una idea. Salís con algo publicado.' },
  { id: 'd2', titulo: 'Tarde de juegos de mesa', fecha: '2027-01-23T18:00', lugar: 'Plaza del barrio', descripcion: 'Para todas las edades.' },
];

function mostrarAviso(texto) { aviso.textContent = texto; aviso.hidden = !texto; }

function fechaLinda(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return iso;
  return d.toLocaleString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function el(tag, texto, clase) {
  const e = document.createElement(tag);
  if (texto) e.textContent = texto;
  if (clase) e.className = clase;
  return e;
}

// Dibuja las tarjetas. "extra" agrega los botones que correspondan a cada actividad.
function dibujar(actividades, extra) {
  lista.replaceChildren();
  if (!actividades.length) { lista.append(el('p', 'Todavía no hay actividades publicadas.', 'vacio')); return; }
  for (const a of actividades) {
    const t = el('article', null, 'tarjeta');
    t.append(el('h2', a.titulo), el('p', `${fechaLinda(a.fecha)} · ${a.lugar}`, 'cuando'));
    if (a.descripcion) t.append(el('p', a.descripcion));
    const acciones = el('div', null, 'acciones');
    t.append(acciones);
    if (extra) extra(a, acciones, t);
    lista.append(t);
  }
}

if (!firebaseConfig) {
  mostrarAviso('Modo demostración: estas actividades son de ejemplo. Falta conectar el login y la base de datos.');
  dibujar(DEMO);
} else {
  iniciar().catch((e) => { console.error(e); mostrarAviso('No se pudo conectar. Probá recargar la página.'); });
}

async function iniciar() {
  const V = '10.12.2';
  const base = `https://www.gstatic.com/firebasejs/${V}`;
  const [{ initializeApp }, auth, fs] = await Promise.all([
    import(`${base}/firebase-app.js`),
    import(`${base}/firebase-auth.js`),
    import(`${base}/firebase-firestore.js`),
  ]);
  const app = initializeApp(firebaseConfig);
  const sesion = auth.getAuth(app);
  const db = fs.getFirestore(app);

  let usuario = null;
  let coordinadora = false;
  let actividades = [];
  const misAnotadas = new Set();

  $('entrar').onclick = () => auth.signInWithPopup(sesion, new auth.GoogleAuthProvider())
    .catch((e) => mostrarAviso(e.code === 'auth/popup-blocked'
      ? 'El navegador bloqueó la ventana de Google. Permití las ventanas emergentes y probá de nuevo.'
      : 'No se pudo entrar con Google.'));
  $('salir').onclick = () => auth.signOut(sesion);

  auth.onAuthStateChanged(sesion, async (u) => {
    usuario = u;
    $('entrar').hidden = !!u;
    $('salir').hidden = !u;
    $('quien').textContent = u ? u.displayName || u.email : '';
    coordinadora = false;
    misAnotadas.clear();
    if (u) {
      coordinadora = (await fs.getDoc(fs.doc(db, 'coordinadoras', u.uid)).catch(() => null))?.exists() || false;
      await Promise.all(actividades.map(async (a) => {
        const s = await fs.getDoc(fs.doc(db, 'actividades', a.id, 'anotados', u.uid)).catch(() => null);
        if (s?.exists()) misAnotadas.add(a.id);
      }));
    }
    $('publicar').hidden = !coordinadora;
    pintar();
  });

  fs.onSnapshot(fs.query(fs.collection(db, 'actividades'), fs.orderBy('fecha')), (snap) => {
    actividades = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    pintar();
  }, () => mostrarAviso('No se pudieron leer las actividades.'));

  function pintar() {
    dibujar(actividades, (a, acciones, tarjeta) => {
      if (!usuario) { acciones.append(el('span', 'Entrá con Google para anotarte.', 'vacio')); return; }
      const anotada = misAnotadas.has(a.id);
      const b = el('button', anotada ? 'Borrarme' : 'Anotarme', anotada ? 'secundario' : '');
      b.onclick = async () => {
        b.disabled = true;
        const ref = fs.doc(db, 'actividades', a.id, 'anotados', usuario.uid);
        try {
          if (anotada) { await fs.deleteDoc(ref); misAnotadas.delete(a.id); }
          else {
            await fs.setDoc(ref, { nombre: usuario.displayName || '', mail: usuario.email, cuando: fs.serverTimestamp() });
            misAnotadas.add(a.id);
          }
        } catch (e) { console.error(e); mostrarAviso('No se pudo guardar. Probá de nuevo.'); }
        pintar();
      };
      acciones.append(b);
      if (anotada) acciones.append(el('span', 'Ya estás anotada/o.', 'vacio'));
      if (coordinadora) {
        const ver = el('button', 'Ver anotados', 'secundario');
        ver.onclick = async () => {
          const s = await fs.getDocs(fs.collection(db, 'actividades', a.id, 'anotados'));
          const ul = el('ul');
          s.forEach((d) => ul.append(el('li', `${d.data().nombre} (${d.data().mail})`)));
          if (s.empty) ul.append(el('li', 'Nadie todavía.'));
          tarjeta.querySelector('ul')?.remove();
          tarjeta.append(ul);
        };
        const borrar = el('button', 'Borrar actividad', 'secundario');
        borrar.onclick = async () => {
          if (!confirm(`¿Borrar "${a.titulo}"?`)) return;
          const s = await fs.getDocs(fs.collection(db, 'actividades', a.id, 'anotados'));
          await Promise.all(s.docs.map((d) => fs.deleteDoc(d.ref)));
          await fs.deleteDoc(fs.doc(db, 'actividades', a.id));
        };
        acciones.append(ver, borrar);
      }
    });
  }

  $('form-actividad').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    try {
      await fs.addDoc(fs.collection(db, 'actividades'), {
        titulo: f.get('titulo').trim(), fecha: f.get('fecha'), lugar: f.get('lugar').trim(),
        descripcion: f.get('descripcion').trim(),
      });
      ev.target.reset();
      mostrarAviso('');
    } catch (e) { console.error(e); mostrarAviso('No se pudo publicar la actividad.'); }
  };
}
