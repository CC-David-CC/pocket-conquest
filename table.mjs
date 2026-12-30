import {connectGameFiles} from '@webos/learning-game-core/workspace';
import {PocketConquestSession} from './model.mjs';
import {goalOf} from './archipelago.mjs';
import {computeLayout} from './layout.mjs';

function createElement(host, tag, className, text) {
  if (host?.ui?.make) {
    return host.ui.make(tag, className, text);
  }
  if (typeof document !== 'undefined') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }
  return {
    tagName: tag.toUpperCase(),
    className: className || '',
    dataset: {},
    children: [],
    style: {},
    append(...kids) { this.children.push(...kids); },
    replaceChildren(...kids) { this.children = kids ? [...kids] : []; },
    setAttribute() {},
    removeAttribute() {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener() {},
    removeEventListener() {}
  };
}

export function mount(host, options = {}) {
  const root = createElement(host, 'div', 'window-content pocket-conquest-app');

  let session = new PocketConquestSession(`conquest-${Date.now()}`, options.players || 3, options.difficulty || 2);
  let selectedSource = null;
  let disposed = false;
  let resizeObserver = null;

  // Header
  const header = createElement(host, 'header', 'conquest-header');
  const titleGroup = createElement(host, 'div', 'conquest-title-group');
  const title = createElement(host, 'h1', 'conquest-title', 'Pocket Conquest');
  titleGroup.append(title);

  const stats = createElement(host, 'div', 'conquest-stats');
  const turnBadge = createElement(host, 'span', 'conquest-badge conquest-turn');
  const phaseBadge = createElement(host, 'span', 'conquest-badge conquest-phase');
  const armyBadge = createElement(host, 'span', 'conquest-badge conquest-armies');

  stats.append(turnBadge, phaseBadge, armyBadge);
  header.append(titleGroup, stats);

  // Main Container
  const main = createElement(host, 'main', 'conquest-main');

  // Left: 6x4 Map
  const mapSection = createElement(host, 'section', 'conquest-map-section');
  mapSection.setAttribute?.('aria-label', 'Tactical Map');
  const mapGrid = createElement(host, 'div', 'conquest-map-grid');
  mapSection.append(mapGrid);

  // Right: Command Console & Battle Intel
  const sidebar = createElement(host, 'aside', 'conquest-sidebar');
  sidebar.setAttribute?.('aria-label', 'Command Console');

  // Footer Actions
  const controls = createElement(host, 'footer', 'conquest-controls');
  const actionBtn = createElement(host, 'button', 'conquest-btn conquest-btn-primary', 'Proceed');
  const restartBtn = createElement(host, 'button', 'conquest-btn conquest-btn-outline', 'New Campaign');
  restartBtn.onclick = () => {
    if (disposed) return false;
    const players = session.players;
    const fresh = new PocketConquestSession(`conquest-${Date.now()}`, players.length, players.find(p=>p.kind==='ai')?.difficulty||2);
    const snapshot = fresh.encodeSave();
    if (files.newDocument) return files.newDocument(snapshot);
    // Standalone play has no account document to detach.
    if (host?.storage?.workspaceFileContext) return false;
    restore(snapshot);
    return true;
  };

  function restore(snapshot) {
    session = PocketConquestSession.fromSave(snapshot);
    selectedSource = null;
    executeAiTurnsIfNeeded();
  }

  controls.append(actionBtn, restartBtn);

  main.append(mapSection, sidebar);
  root.append(header, main, controls);
  sidebar.setAttribute?.('aria-live', 'polite');

  function executeAiTurnsIfNeeded() {
    while (session.phase !== 'over' && session.players[session.currentPlayer]?.kind === 'ai') {
      try {
        session.runAiTurn();
      } catch {
        break;
      }
    }
    render();
  }

  function handleTerritoryClick(territory) {
    if (session.phase === 'over' || session.players[session.currentPlayer].kind !== 'human') return;

    if (session.phase === 'reinforce') {
      if (territory.owner === session.currentPlayer && session.reinforcements > 0) {
        session.placeReinforcement(territory.id, 1);
        render();
      }
      return;
    }

    if (session.phase === 'attack') {
      if (selectedSource === null) {
        if (territory.owner === session.currentPlayer && territory.armies > 1) {
          selectedSource = territory.id;
          render();
        }
      } else {
        if (territory.id === selectedSource) {
          selectedSource = null;
          render();
        } else if (territory.owner === session.currentPlayer && territory.armies > 1) {
          selectedSource = territory.id;
          render();
        } else if (territory.owner !== session.currentPlayer) {
          // Attempt attack
          const legal = session.legalAttacks().find(a => a.from === selectedSource && a.to === territory.id);
          if (legal) {
            session.attack(selectedSource, territory.id, legal.max);
            selectedSource = null;
            render();
          }
        }
      }
      return;
    }

    if (session.phase === 'fortify') {
      if (selectedSource === null) {
        if (territory.owner === session.currentPlayer && territory.armies > 1) {
          selectedSource = territory.id;
          render();
        }
      } else {
        if (territory.id === selectedSource) {
          selectedSource = null;
          render();
        } else if (territory.owner === session.currentPlayer) {
          const legal = session.legalFortifies().find(f => f.from === selectedSource && f.to === territory.id);
          if (legal) {
            session.fortify(selectedSource, territory.id, legal.max);
            selectedSource = null;
            session.endTurn();
            executeAiTurnsIfNeeded();
          }
        }
      }
      return;
    }
  }

  function renderMap() {
    mapGrid.replaceChildren();
    const territories = session.territories;
    const moves = selectedSource === null ? [] : session.phase === 'attack'
      ? session.legalAttacks() : session.legalFortifies();
    const targets = new Map(moves.filter(move => move.from === selectedSource).map(move => [move.to, move.max]));
    territories.forEach(t => {
      const cell = createElement(host, 'button', `conquest-cell owner-${t.owner} region-${t.region}`);
      cell.setAttribute?.('aria-pressed', String(selectedSource === t.id));
      if (selectedSource === t.id) cell.classList?.add('selected-source');

      const amount = targets.get(t.id);
      const action = session.phase === 'attack' ? 'Attack' : 'Move';
      if (amount) cell.classList?.add('legal-target');
      const idTag = createElement(host, 'div', 'cell-id', amount ? `➜ S-${t.id}` : `S-${t.id}`);
      const armiesCount = createElement(host, 'div', 'cell-armies', `${t.armies}`);
      const ownerName = createElement(host, 'div', 'cell-owner', session.players[t.owner].kind==='human' ? 'P'+(t.owner+1) : 'AI '+t.owner);

      cell.setAttribute?.('aria-label', `Sector S-${t.id}, ${ownerName.textContent}, ${t.armies} armies${amount ? `, ${action} with ${amount} armies` : ''}`);
      cell.append(idTag, armiesCount, ownerName);
      cell.onclick = () => {
        const focused = cell.ownerDocument?.activeElement === cell;
        handleTerritoryClick(t);
        if (focused) root.querySelectorAll('.conquest-cell')[t.id]?.focus({preventScroll:true});
      };
      mapGrid.append(cell);
    });
  }

  function renderSidebar() {
    sidebar.replaceChildren();
    const state = session.state;
    actionBtn.disabled = session.phase === 'over' ||
      (session.phase === 'reinforce' && session.reinforcements > 0);
    turnBadge.textContent = `Turn ${state.turn}`;
    phaseBadge.textContent = `Phase: ${session.phase.toUpperCase()}`;
    armyBadge.textContent = session.phase === 'reinforce' ? `Reinforcements: ${session.reinforcements}` : `Player: ${session.currentPlayer+1}`;

    const intelBox = createElement(host, 'div', 'conquest-card intel-card');
    const intelTitle = createElement(host, 'h3', 'intel-title', 'Strategic Directive');
    const directiveText = createElement(host, 'p', 'intel-text');

    if (session.phase === 'over') {
      armyBadge.textContent = 'Final tally';
      intelTitle.textContent = state.result === 'human-win' ? 'Victory!' : 'Campaign over';
      directiveText.textContent = state.result === 'human-win'
        ? `You control all ${state.territories.length} sectors after ${state.turn} turns.`
        : `You lost your last sector on turn ${state.turn}. Start a new campaign to try again.`;
      actionBtn.textContent = 'Campaign Finished';
      actionBtn.onclick = null;
    } else if (session.phase === 'reinforce') {
      directiveText.textContent = session.reinforcements > 0 ? `Select a friendly sector to place a reinforcement. Remaining: ${session.reinforcements}.` : 'All reinforcements stationed. Ready to advance to the Attack phase.';
      actionBtn.textContent = 'Advance to Attack ▶';
      actionBtn.onclick = () => {
        if (session.reinforcements === 0) {
          session.finishReinforcement();
          render();
        }
      };
    } else if (session.phase === 'attack') {
      directiveText.textContent = selectedSource !== null ? `Sector S-${selectedSource} ready to assault. Tap a marked enemy to attack with up to 3 armies.` : 'Tap an owned sector with >1 armies to target an assault, or finish attacks.';
      actionBtn.textContent = 'Finish Attacks -> Fortify ▶';
      actionBtn.onclick = () => {
        session.finishAttack();
        selectedSource = null;
        render();
      };
    } else if (session.phase === 'fortify') {
      directiveText.textContent = selectedSource !== null ? `Moving armies from S-${selectedSource}. Tap a marked ally to move all available armies.` : 'Optionally reposition armies along connected lines, or pass turn.';
      actionBtn.textContent = 'Pass Fortify & End Turn ▶';
      actionBtn.onclick = () => {
        session.endTurn();
        selectedSource = null;
        executeAiTurnsIfNeeded();
      };
    }

    if(state.voyage){
      if(state.phase==='over'){
        intelTitle.textContent='Player '+(state.winner+1)+' wins.';
        directiveText.textContent='Finished in round '+state.voyage.round+'.';
      }
      intelBox.append(createElement(host,'p','intel-text',goalOf(state)));
    }
    intelBox.append(intelTitle, directiveText);

    // Territory summary
    const statusBox = createElement(host, 'div', 'conquest-card status-card');
    const counts = state.players.map(player => {
      const count = state.territories.filter(t => t.owner === player.id).length;
      return `${player.kind==='human' ? 'P'+(player.id+1) : 'AI ' + player.id} ${count}`;
    });
    const tally = createElement(host, 'div', 'conquest-tally', 'Territories: ' + counts.join(' | '));
    statusBox.append(tally);

    sidebar.append(intelBox, statusBox);
  }

  function render() {
    if (disposed) return;
    renderMap();
    renderSidebar();
  }

  const files = connectGameFiles(host, {
    header,
    id: 'pocket-conquest',
    title: 'Pocket Conquest',
    serialize: () => session.encodeSave(),
    restore,
  });

  render();

  if (typeof ResizeObserver !== 'undefined' && root.getBoundingClientRect) {
    resizeObserver = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      const layout = computeLayout(width, height);
      if (root.dataset) root.dataset.tier = layout.tier;
    });
    resizeObserver.observe(root);
  }

  return {
    element: root,
    get session() { return session; },
    ready: files.ready,
    requestClose: files.requestClose,
    dispose() {
      files.dispose?.();
      disposed = true;
      resizeObserver?.disconnect();
      resizeObserver = null;
      root.replaceChildren?.();
    }
  };
}
