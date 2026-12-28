(() => {
  const NS = 'http://www.w3.org/2000/svg';
  const $ = id => document.getElementById(id);
  const map = $('map'), list = $('index'), image = $('photo'), scroller = document.querySelector('.scroller');
  const query = new URLSearchParams(location.search);
  const style = ['crown', 'flat', 'circle'].includes(query.get('shape')) ? query.get('shape') : 'crown';

  let photo = PHOTOS.find(p => [p.number, p.id].includes(query.get('photo'))) || PHOTOS[0];
  let set = 'existing';
  let naming = query.get('names') === 'scientific' ? 'scientific' : 'name'; // which name the list and labels use
  let shapes = []; // { name, label, node, ... }
  let labels;
  let listed = null; // the name highlighted from the list, if any

  const svg = (tag, attributes = {}) => {
    const node = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) node.setAttribute(k, v);
    return node;
  };

  function draw() {
    image.src = 'photos/' + photo.file;
    image.width = photo.width;
    image.height = photo.height;
    $('credit').textContent = photo.credit;
    map.setAttribute('viewBox', `0 0 ${photo.width} ${photo.height}`);

    const trees = TREES.filter(t => (set === 'new') === Boolean(t.planted));
    shapes = Shapes.build(trees, photo, style, naming);
    map.replaceChildren(...shapes.map(shape => {
      shape.node = svg('g', { class: 'tree' });
      shape.node.append(svg('path', { d: shape.path }));
      shape.node.shape = shape;
      return shape.node;
    }));
    labels = svg('g');
    map.append(labels);

    const counts = new Map();
    for (const s of shapes) counts.set(s.name, (counts.get(s.name) || 0) + s.count);
    list.replaceChildren(...[...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([name, count], i) => {
      const item = document.createElement('li');
      item.tabIndex = i ? -1 : 0;
      item.dataset.name = name;
      const number = document.createElement('span');
      number.textContent = count;
      item.append(name, number);
      return item;
    }));
  }

  // Redraws for another photo or set of trees, keeping a name highlighted from the
  // list, so that one species can be compared from view to view.
  function redraw() {
    const focused = list.contains(document.activeElement);
    const name = listed ?? (focused ? document.activeElement.dataset.name : null);
    const itemNamed = () => [...list.children].find(li => li.dataset.name === name);
    const height = itemNamed()?.offsetTop - list.scrollTop, scroll = list.scrollTop;
    draw();
    const item = itemNamed();
    list.scrollTop = item ? item.offsetTop - height : scroll; // the name stays under the pointer
    if (item && focused) {
      for (const li of list.children) li.tabIndex = li === item ? 0 : -1;
      item.focus({ preventScroll: true });
    }
    if (item) highlightName(name); else listed = null;
  }

  // Keeps the choices in the address, so that a view can be linked to
  function remember(key, value) {
    query.set(key, value);
    try { history.replaceState(null, '', '?' + query + location.hash); } catch { /* not allowed when opened as a file */ }
  }

  let wanted = photo;
  async function show(next) {
    wanted = next;
    $('photo-select').value = next.id;
    remember('photo', next.number || next.id);
    // Wait for the picture, so that its outlines never appear over the previous one
    const picture = new Image();
    picture.src = 'photos/' + next.file;
    try { await picture.decode(); } catch { /* draw anyway, over the missing picture */ }
    if (wanted !== next) return; // another photo was chosen meanwhile
    photo = next;
    redraw();
  }

  // Highlights the given shapes, labelling as many as fit without overlapping.
  function highlight(chosen, name) {
    for (const s of shapes) s.node.classList.toggle('on', chosen.includes(s));
    for (const item of list.children) item.classList.toggle('on', item.dataset.name === name);
    labels.replaceChildren();
    const size = 13 * photo.width / map.clientWidth;
    const taken = [];
    for (const s of chosen) {
      const [, top, , height] = s.box;
      const y = height < size * 2.5 ? top + height + size * 0.8 : s.label[1]; // below shapes too small to hold it
      const text = svg('text', { class: 'label', y, 'font-size': size });
      text.textContent = s.name;
      labels.append(text);
      const half = text.getComputedTextLength() / 2 + size * 0.2;
      const x = Math.min(Math.max(s.label[0], half), photo.width - half);
      text.setAttribute('x', x);
      if (taken.some(t => Math.abs(t.x - x) < t.half + half && Math.abs(t.y - y) < size * 1.2)) text.remove();
      else taken.push({ x, y, half });
    }
  }
  const clear = () => { listed = null; highlight([], null); };

  function highlightName(name) {
    listed = name;
    const chosen = shapes.filter(s => s.name === name);
    highlight(chosen, name);
    // On a phone the photo is wider than the screen: bring a match into view.
    if (chosen.length && scroller.scrollWidth > scroller.clientWidth) {
      const scale = map.clientWidth / photo.width;
      const xs = chosen.map(s => s.label[0] * scale);
      const left = scroller.scrollLeft, right = left + scroller.clientWidth;
      if (!xs.some(x => x > left + 20 && x < right - 20)) {
        scroller.scrollTo({ left: xs[0] - scroller.clientWidth / 2, behavior: 'smooth' });
      }
    }
  }

  // The map: mouse hover, or a finger moved over the photo.
  function highlightAt(event) {
    const shape = document.elementFromPoint(event.clientX, event.clientY)?.closest('.tree')?.shape;
    if (!shape) return clear();
    listed = null;
    highlight([shape], shape.name);
    const item = [...list.children].find(li => li.dataset.name === shape.name);
    // Scroll the list only, never the page
    if (item.offsetTop < list.scrollTop || item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = item.offsetTop - list.clientHeight / 2;
    }
  }
  map.addEventListener('pointermove', highlightAt);
  map.addEventListener('pointerdown', event => {
    map.classList.toggle('show-all', event.pointerType !== 'mouse');
    highlightAt(event);
  });
  map.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') clear(); });

  // The list: hover, tap, or keyboard.
  const itemOf = event => event.target.closest('li');
  list.addEventListener('mouseover', event => { if (itemOf(event)) highlightName(itemOf(event).dataset.name); });
  list.addEventListener('mouseleave', clear);
  list.addEventListener('click', event => { if (itemOf(event)) highlightName(itemOf(event).dataset.name); });
  list.addEventListener('focusin', event => { if (itemOf(event)) highlightName(itemOf(event).dataset.name); });
  list.addEventListener('focusout', clear);
  list.addEventListener('keydown', event => {
    const items = [...list.children], at = items.indexOf(itemOf(event));
    const to = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: items.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = items[(to + items.length) % items.length];
    for (const item of items) item.tabIndex = item === next ? 0 : -1;
    next.focus();
  });

  for (const button of document.querySelectorAll('[data-set]')) {
    button.addEventListener('click', () => {
      set = button.dataset.set;
      for (const b of document.querySelectorAll('[data-set]')) b.setAttribute('aria-pressed', b === button);
      redraw();
    });
  }

  const showNaming = () => {
    for (const b of document.querySelectorAll('[data-naming]')) b.setAttribute('aria-pressed', b.dataset.naming === naming);
  };
  for (const button of document.querySelectorAll('[data-naming]')) {
    button.addEventListener('click', () => {
      if (button.dataset.naming === naming) return;
      naming = button.dataset.naming;
      remember('names', naming === 'scientific' ? 'scientific' : 'common');
      showNaming();
      listed = null;
      draw();
      list.scrollTop = 0;
    });
  }
  showNaming();

  if (PHOTOS.length > 1) {
    $('photo-choice').hidden = false;
    $('photo-select').append(...PHOTOS.map(p => new Option(p.number ? `${p.number}. ${p.title}` : p.title, p.id, false, p === photo)));
    $('photo-select').addEventListener('change', event => show(PHOTOS.find(p => p.id === event.target.value)));

    // Keys 1 to 9 choose the photo with that number
    document.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || !/^[1-9]$/.test(event.key)) return;
      const next = PHOTOS.find(p => p.number === event.key);
      if (!next) return;
      event.preventDefault();
      if (next !== wanted) show(next);
    });
  }

  draw();
})();
