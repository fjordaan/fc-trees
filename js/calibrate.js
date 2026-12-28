(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const LARGEST = 2560; // photos are saved no wider than this
  const $ = id => document.getElementById(id);
  const map = $('map'), image = $('photo');
  const byRef = new Map(TREES.map(t => [t.ref, t]));
  const optionText = t => `${t.name} (${t.ref})`;
  const byOption = new Map(TREES.map(t => [optionText(t), t]));

  let photo = null; // the entry being made, as in photos.js
  let picture = null; // canvas with a newly opened photo, ready to download
  let dragging = null;

  $('trees').append(...TREES.map(t => new Option('', optionText(t))));
  $('existing').append(...PHOTOS.map(p => new Option(p.number ? `${p.number}. ${p.title}` : p.title, p.id)));

  const svg = (tag, attributes) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
    return node;
  };
  const nameOf = p => (p.ref ? byRef.get(p.ref)?.name ?? `Missing tree ${p.ref}` : `${p.lat}, ${p.lon}`);

  function open(entry, src) {
    photo = entry;
    image.src = src;
    $('title').value = photo.title;
    $('credit').value = photo.credit;
    $('save-photo').disabled = !picture;
    update();
  }

  function update() {
    const marks = photo.points
      .map(p => ({ point: p, world: Geometry.pointPosition(p, byRef), x: p.x, y: p.y }))
      .filter(m => m.world);
    photo.camera = Geometry.solveCamera(marks, photo.width, photo.height);
    render(marks);
  }

  function render(marks) {
    const { width, height, camera } = photo;
    const unit = width / 1280;
    map.setAttribute('viewBox', `0 0 ${width} ${height}`);
    map.replaceChildren();
    const project = camera && Geometry.projector(camera, width, height);
    if (camera) {
      for (const tree of TREES) {
        if (tree.planted || !Shapes.isDrawn(tree)) continue;
        const e = Geometry.crownEllipse(tree, camera, width, height);
        if (e) map.append(svg('polygon', { class: 'guide', points: Geometry.ellipsePolygon(e, 2 * unit).map(p => p.map(v => v.toFixed(1)).join()).join(' ') }));
      }
    }
    const scale = width / map.clientWidth;
    const errors = [];
    $('marks').replaceChildren();
    for (const { point, world } of marks) {
      const p = project?.(world);
      const error = p && Math.hypot(p[0] - point.x, p[1] - point.y) / unit;
      if (p) {
        errors.push(error);
        map.append(svg('line', { class: 'error', x1: point.x, y1: point.y, x2: p[0], y2: p[1] }));
      }
      const mark = svg('circle', { class: 'mark', cx: point.x, cy: point.y, r: 5 * scale });
      mark.point = point;
      const text = svg('text', { x: point.x + 9 * scale, y: point.y, 'font-size': 12 * scale });
      text.textContent = nameOf(point);
      map.append(mark, text);

      const item = document.createElement('li'), name = document.createElement('span'), off = document.createElement('span'), remove = document.createElement('button');
      name.textContent = nameOf(point);
      if (p) off.textContent = error.toFixed(0) + ' px';
      off.classList.toggle('off', error > 15);
      remove.type = 'button';
      remove.textContent = 'Remove';
      remove.addEventListener('click', () => { photo.points = photo.points.filter(q => q !== point); update(); });
      item.append(name, off, remove);
      $('marks').append(item);
    }
    errors.sort((a, b) => a - b);
    $('status').textContent = camera
      ? `${marks.length} marks, typically ${errors[errors.length >> 1].toFixed(1)} px out. Check that the outlines sit on the trees.`
      : `${marks.length} of at least 4 marks placed.`;
    $('save-list').disabled = !camera;
  }

  $('file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    let bitmap;
    try { bitmap = await createImageBitmap(file); } catch { $('status').textContent = 'That file could not be read as an image.'; return; }
    const shrink = Math.min(1, LARGEST / bitmap.width);
    picture = document.createElement('canvas');
    picture.width = Math.round(bitmap.width * shrink);
    picture.height = Math.round(bitmap.height * shrink);
    const context = picture.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, picture.width, picture.height);
    const id = file.name.replace(/\.\w+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'photo';
    $('existing').value = '';
    const number = id.match(/^(\d+[a-z]?)-/)?.[1]; // from a file name such as 7a-far-corner.jpg
    open({ id, ...(number && { number }), title: '', file: id + '.jpg', width: picture.width, height: picture.height, credit: '', points: [], camera: null }, URL.createObjectURL(file));
  });

  $('existing').addEventListener('change', event => {
    const entry = PHOTOS.find(p => p.id === event.target.value);
    if (!entry) return;
    picture = null;
    $('file').value = '';
    open(structuredClone(entry), 'photos/' + entry.file);
  });

  $('zoom').addEventListener('input', event => {
    document.querySelector('.stage .photo').style.width = event.target.value * 100 + '%';
    if (photo) update();
  });

  // Choosing a tree and typing a position are alternatives
  $('tree').addEventListener('input', () => { $('position').value = ''; });
  $('position').addEventListener('input', () => { $('tree').value = ''; });

  function chosenPoint() {
    const typed = $('tree').value.trim();
    const tree = byOption.get(typed) || byRef.get(typed);
    if (tree) return { ref: tree.ref, ...($('at').value === 'base' && { at: 'base' }) };
    const numbers = $('position').value.split(/[,\s]+/).filter(Boolean).map(Number);
    if (numbers.length === 2 && Math.abs(numbers[0] - 51.48) < 0.05 && Math.abs(numbers[1] + 0.216) < 0.05) return { lat: numbers[0], lon: numbers[1] };
    return null;
  }

  const place = event => {
    const box = map.getBoundingClientRect(), k = photo.width / box.width;
    return { x: Math.round((event.clientX - box.left) * k * 10) / 10, y: Math.round((event.clientY - box.top) * k * 10) / 10 };
  };

  map.addEventListener('pointerdown', event => {
    if (!photo) return;
    if (event.target.point) {
      dragging = event.target.point;
      map.setPointerCapture(event.pointerId);
      return;
    }
    const point = chosenPoint();
    if (!point) { $('status').textContent = 'First pick a tree from the list, or type a position near the cemetery.'; return; }
    photo.points = photo.points.filter(p => !point.ref || p.ref !== point.ref); // marking a tree again moves it
    photo.points.push({ ...point, ...place(event) });
    $('tree').value = $('position').value = '';
    update();
  });
  map.addEventListener('pointermove', event => {
    if (!dragging) return;
    Object.assign(dragging, place(event));
    update();
  });
  const drop = () => { dragging = null; };
  map.addEventListener('pointerup', drop);
  map.addEventListener('pointercancel', drop);

  function download(blob, name) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  }

  $('save-photo').addEventListener('click', () => picture.toBlob(blob => download(blob, photo.file), 'image/jpeg', 0.85));

  $('save-list').addEventListener('click', () => {
    photo.title = $('title').value.trim() || photo.id;
    photo.credit = $('credit').value.trim() || 'Aerial photo';
    const camera = Object.fromEntries(Object.entries(photo.camera).map(([k, v]) => [k, Math.round(v * 1000) / 1000]));
    const entry = { ...photo, camera };
    const at = PHOTOS.findIndex(p => p.id === photo.id);
    if (at < 0) PHOTOS.push(entry); else PHOTOS[at] = entry;
    PHOTOS.sort((a, b) => (a.number || '~').localeCompare(b.number || '~', 'en', { numeric: true }));
    const json = JSON.stringify(PHOTOS, null, 2)
      .replace(/\{\s+("(?:ref|lat)"[^{}]*?)\s+\}/g, (_, inner) => `{ ${inner.replace(/\s+/g, ' ')} }`);
    download(new Blob(['// The aerial photos the map can use, first one by default. Made with calibrate.html.\nwindow.PHOTOS = ' + json + ';\n'], { type: 'text/javascript' }), 'photos.js');
  });
})();
