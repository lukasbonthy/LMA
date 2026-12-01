(() => {
  'use strict';

  function tag(name, className, value) {
    const el = document.createElement(name);
    el.className = className;
    if (value != null) el.textContent = value;
    return el;
  }

  function draw(node, visual) {
    node.replaceChildren();
    node.hidden = !visual;
    if (!visual) return;
    const figure = tag('figure','academy-film-diagram is-' + visual.type);
    figure.append(tag('figcaption','film-diagram-heading',visual.title));
    if (visual.type === 'balance') {
      const list = tag('dl','film-ledger');
      for (const [label,value] of visual.rows) {
        const row = tag('div','film-ledger-row');
        row.append(tag('dt','',label),tag('dd','',value));
        list.append(row);
      }
      if (visual.result) {
        const row = tag('div','film-ledger-result');
        row.append(tag('dt','',visual.result[0]),tag('dd','',visual.result[1]));
        list.append(row);
      }
      figure.append(list);
    } else if (visual.type === 'steps') {
      const list=tag('ol','film-process');
      visual.rows.forEach((label,i)=>{
        const row = tag('li','',label);
        if (i === visual.active) row.dataset.current = '';
        list.append(row);
      });
      figure.append(list);
    } else {
      for (const line of visual.rows) figure.append(tag('p','',line));
    }
    node.append(figure);
  }
  window.AcademyFilmVisuals = { draw };
})();
