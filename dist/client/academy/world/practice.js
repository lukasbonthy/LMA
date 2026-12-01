const STORAGE_PREFIX = 'lukas-mindset-academy:practice:v1:';
const session = new Map();
const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency', currency: 'USD', maximumFractionDigits: 0,
});

const choiceActivities = {
  'earn-with-value': {
    title: 'Ask about the last time',
    scenario: 'A café owner says the printed menu is always behind. You have time for one first question.',
    questions: [{
      key: 'question',
      label: 'What would you ask?',
      options: [
        ['process', 'What happened the last time a price changed?', 'That asks for a real example. Follow the steps from the price change to the next print, and ask where the delay came in.'],
        ['style', 'What should the menu look like?', 'That could help you design it later. First find out who changes the prices and how often the current process breaks down.'],
        ['price', 'What would you pay for a redesign?', 'Pricing comes faster once you know what they need. A way to update prices might solve more than a new design.'],
      ],
    }],
  },
  'start-with-jesus': {
    title: 'Trace Jesus’ announcement and invitation',
    scenario: 'Read Mark 1:14–20 and follow the passage from the announcement in Galilee to the call beside the sea.',
    questions: [
      {
        key: 'announcement',
        label: 'What happens in verses 14–15?',
        options: [
          ['good-news', 'Jesus announces God’s kingdom and calls people to respond.', 'The kingdom draws near before Jesus calls the hearers to repent and believe. Pay attention to how the good news comes first.'],
          ['boats', 'Jesus calls the fishermen to leave their boats.', 'The call beside the water comes in verses 16–20. Verses 14–15 give the announcement that leads into it.'],
        ],
      },
      {
        key: 'invitation',
        label: 'What detail stands out in verses 16–20?',
        options: [
          ['work', 'Jesus calls people while they are working.', 'Simon and Andrew are casting a net, and James and John are mending nets. Notice how Jesus’ invitation interrupts an ordinary day.'],
          ['follow', 'The fishermen leave their nets and follow Jesus.', 'Mark shows the response through action. As you reread, notice what the fishermen leave and whom they go with.'],
        ],
      },
    ],
  },
  'read-scripture-well': {
    title: 'Separate observation from interpretation',
    scenario: 'Compare two notes on Mark 4:1–20. An observation points to a detail you can locate. An interpretation explains what that detail means.',
    questions: [
      {
        key: 'scene',
        label: '“Jesus taught from a boat as the crowd stayed on shore.”',
        options: [
          ['observation', 'Observation', 'Verse 1 describes where Jesus and the crowd were. You can point to it directly.'],
          ['interpretation', 'Interpretation', 'Check verse 1. This note describes the setting as it appears in the text. It still leaves the question of why it matters open.'],
        ],
      },
      {
        key: 'meaning',
        label: '“The story warns that distractions can keep someone from receiving the message.”',
        options: [
          ['observation', 'Observation', 'The thorns choking the seed is a detail in the text. This note draws out what that detail means.'],
          ['interpretation', 'Interpretation', 'This note connects the story to its meaning. Verses 18–19 give evidence for that reading when Jesus explains the thorns.'],
        ],
      },
    ],
  },
  'prayer-and-discipleship': {
    title: 'Pray from one line',
    scenario: 'In Matthew 6:9–13, Jesus prays for God’s name and kingdom before bringing daily needs. Choose one theme to pray through privately.',
    questions: [{
      key: 'theme',
      label: 'Where will you pause?',
      options: [
        ['kingdom', 'God’s kingdom and will', 'Pause over verse 10. Ask that one decision today would reflect what God wants, and leave a moment to listen.'],
        ['bread', 'Daily bread', 'Pause over verse 11. Name a need for today. Remember that Jesus says “us,” and bring someone else’s daily needs to mind too.'],
        ['forgiveness', 'Forgiveness', 'Pause over verse 12. Ask God for forgiveness and consider where you need his help to forgive someone else.'],
      ],
    }],
  },
  'focus-on-purpose': {
    title: 'Give the focus block a finish line',
    scenario: 'You have 25 minutes to start an essay. Choose the outcome you would put beside you before the timer starts.',
    questions: [{
      key: 'finish',
      label: 'What should be on the page at the end?',
      options: [
        ['study', 'Spend 25 minutes on the essay.', 'This names the time available. Add a result you can check at the end of those 25 minutes.'],
        ['essay', 'Finish the entire essay.', 'That’s easy to check, but it may depend on research and revisions you cannot finish in one block. Pick the first part you can move forward.'],
        ['outline', 'Write a working thesis and three supporting points.', 'This gives you a result to check at the end. Start with a rough thesis, then use the rest of the time to find the strongest points.'],
      ],
    }],
  },
  'handle-setbacks': {
    title: 'Turn a result into a next attempt',
    scenario: 'You got six of ten questions right on a practice quiz. Your first reaction was “I’m terrible at this.”',
    questions: [
      {
        key: 'evidence',
        label: 'What could go in the facts column?',
        options: [
          ['score', 'I got six out of ten questions right.', 'That result is specific. It gives you something concrete to review without making a claim about your ability.'],
          ['label', 'I’m bad at the subject.', 'That sounds like a reaction to the score. Write the result first, then name the reaction separately.'],
        ],
      },
      {
        key: 'next',
        label: 'What can you influence before the next quiz?',
        options: [
          ['review', 'Sort the four misses by topic and retry two.', 'That turns the score into a short review. After retrying, check whether you can explain each answer in your own words.'],
          ['avoid', 'Skip the missed questions and do a new quiz.', 'A fresh quiz can wait. Looking at what went wrong gives you evidence about what to practice before a new attempt.'],
        ],
      },
    ],
  },
};

function node(name, className, text) {
  const element = document.createElement(name);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

function load(key) {
  try {
    const value = localStorage.getItem(key);
    if (value != null) {
      const parsed = JSON.parse(value);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
  } catch {
    // The active tab can still retain controls when storage is disabled.
  }
  return session.get(key) ?? {};
}

function save(key, state) {
  session.set(key, state);
  try {
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // There is no reason to interrupt an exercise over browser storage.
  }
}

function activitySection(container, title, description) {
  const heading = node('h4', '', title);
  heading.id = container.id + '-heading';
  const section = node('section', 'practice-module');
  section.setAttribute('aria-labelledby', heading.id);
  section.append(heading, node('p', 'practice-intro', description));
  container.append(section);
  return section;
}

function statusLine(className) {
  const element = node('p', className);
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-atomic', 'true');
  return element;
}

function choicePractice(section, activity, state, update) {
  function progress() {
    return activity.questions.filter((question) =>
      question.options.some(([value]) => state[question.key] === value)
    ).length / activity.questions.length;
  }

  for (const { key, label, options } of activity.questions) {
    const group = node('fieldset', 'practice-questions');
    group.append(node('legend', '', label));
    const feedback = statusLine('practice-feedback');
    for (const [value, caption, explanation] of options) {
      const label = node('label', 'practice-choice');
      const input = node('input');
      input.type = 'radio';
      input.name = section.getAttribute('aria-labelledby') + '-' + key;
      input.value = value;
      input.checked = state[key] === value;
      if (input.checked) feedback.textContent = explanation;
      input.addEventListener('change', () => {
        if (!input.checked) return;
        state[key] = value;
        feedback.textContent = explanation;
        update(progress());
      });
      label.append(input, node('span', '', caption));
      group.append(label);
    }
    group.append(feedback);
    section.append(group);
  }
  return progress();
}

function rangeValue(value, defaultValue, maximum) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return defaultValue;
  return Math.max(0, Math.min(maximum, value));
}

function rangeControl(section, label, { value, maximum, step, format, onInput }) {
  const row = node('label', 'practice-range');
  const header = node('span', 'practice-range-header');
  const labelText = node('span', '', label);
  const displayValue = node('span', '', format(value));
  displayValue.setAttribute('aria-hidden', 'true');
  header.append(labelText, displayValue);

  const slider = node('input');
  slider.type = 'range';
  slider.min = 0;
  slider.max = maximum;
  slider.step = step;
  slider.value = value;
  slider.setAttribute('aria-valuetext', format(value));
  slider.addEventListener('input', () => {
    const nextValue = slider.valueAsNumber;
    const formatted = format(nextValue);
    displayValue.textContent = formatted;
    slider.setAttribute('aria-valuetext', formatted);
    onInput(nextValue);
  });
  row.append(header, slider);
  section.append(row);
}

function budgetPractice(section, state, update) {
  const spendable = 640 - 410;
  let savings = rangeValue(state.savings, 50, spendable);
  let flexible = rangeValue(state.flexible, 80, spendable);
  const result = statusLine('practice-result');
  const balance = node('strong');
  const feedback = node('span');
  result.append(balance, feedback);
  function showBalance() {
    const remaining = spendable - savings - flexible;
    if (remaining < 0) {
      balance.textContent = dollars.format(-remaining) + ' over budget';
      feedback.textContent = 'Reduce savings or flexible spending to cover the whole plan with this paycheck.';
    } else if (remaining === 0) {
      balance.textContent = 'Paycheck fully assigned';
      feedback.textContent = 'All $640 is planned, including the $410 due before payday.';
    } else {
      balance.textContent = dollars.format(remaining) + ' still available';
      feedback.textContent = 'Keep it available or assign it to a priority before you spend.';
    }
  }
  const intensity = () => Math.min(1, (savings + flexible) / spendable);
  const makeRange = (label, value, onInput) =>
    rangeControl(section, label, { value, maximum: spendable, step: 5, format: dollars.format, onInput });
  makeRange('Set aside for savings', savings, (value) => {
    savings = state.savings = value;
    showBalance();
    update(intensity());
  });
  makeRange('Plan for flexible spending', flexible, (value) => {
    flexible = state.flexible = value;
    showBalance();
    update(intensity());
  });
  showBalance();
  section.append(result);
  return intensity();
}

function compoundingPractice(section, state, update) {
  let deposit = rangeValue(state.deposit, 50, 200);
  let rate = rangeValue(state.rate, 5, 10);
  const outcomes = node('dl', 'practice-totals');
  outcomes.setAttribute('aria-live', 'polite');
  outcomes.setAttribute('aria-atomic', 'true');
  const detail = [];
  for (const horizon of [5, 10]) {
    const row = node('div');
    const label = node('dt', '', horizon + ' years');
    const amount = node('dd');
    const estimate = node('strong');
    const growth = node('small');
    amount.append(estimate, growth);
    row.append(label, amount);
    outcomes.append(row);
    detail.push({ horizon, estimate, growth });
  }
  function showBalances() {
    const monthlyRate = (1 + rate / 100) ** (1 / 12) - 1;
    for (const { horizon, estimate, growth } of detail) {
      const months = horizon * 12;
      let balance = 100;
      for (let month = 0; month < months; month++) balance = balance * (1 + monthlyRate) + deposit;
      estimate.textContent = dollars.format(balance);
      growth.textContent = dollars.format(Math.max(0, balance - 100 - deposit * months)) + ' in modeled growth';
    }
  }
  const intensity = () => .6 * deposit / 200 + .4 * rate / 10;
  rangeControl(section, 'Monthly deposit', {
    value: deposit, maximum: 200, step: 5, format: dollars.format,
    onInput(value) {
      deposit = state.deposit = value;
      showBalances();
      update(intensity());
    },
  });
  rangeControl(section, 'Assumed annual growth', {
    value: rate, maximum: 10, step: 1, format: (value) => value + '%',
    onInput(value) {
      rate = state.rate = value;
      showBalances();
      update(intensity());
    },
  });
  showBalances();
  section.append(outcomes, node('p', 'practice-detail',
    'Hypothetical illustration with $100 to start, deposits at month-end, and monthly compounding. Returns can vary or be negative. The example excludes taxes and fees.'));
  return intensity();
}

const cues = {
  breakfast: 'After breakfast',
  home: 'When I get home',
  teeth: 'After I brush my teeth at night',
};
const actions = {
  read: ['read two pages', 'read one paragraph'],
  desk: ['clear my desk for five minutes', 'put away one item'],
  cards: ['review five flashcards', 'review one flashcard'],
};

function selectControl(label, prompt, values, value, onChange) {
  const row = node('label', 'practice-select');
  const select = node('select');
  const empty = node('option', '', prompt);
  empty.value = '';
  select.append(empty);
  for (const [key, text] of Object.entries(values)) {
    const option = node('option', '', text);
    option.value = key;
    select.append(option);
  }
  select.value = value;
  select.addEventListener('change', () => onChange(select.value));
  row.append(node('span', '', label), select);
  return row;
}

function disciplinePractice(section, state, update) {
  let cue = Object.hasOwn(cues, state.cue) ? state.cue : '';
  let action = Object.hasOwn(actions, state.action) ? state.action : '';
  const result = statusLine('practice-result');
  function showPlan() {
    result.textContent = cue && action
      ? cues[cue] + ', I’ll ' + actions[action][0] + '. On a busy day, I’ll ' + actions[action][1] + '.'
      : 'Choose a cue and an action to see the plan.';
  }
  const progress = () => (Number(Boolean(cue)) + Number(Boolean(action))) / 2;
  const choices = node('div', 'practice-select-grid');
  choices.append(
    selectControl('When to begin', 'Choose a cue', cues, cue, (value) => {
      cue = state.cue = value;
      showPlan();
      update(progress());
    }),
    selectControl('What to do', 'Choose an action',
      Object.fromEntries(Object.entries(actions).map(([key, pair]) => [key, pair[0][0].toUpperCase() + pair[0].slice(1)])),
      action, (value) => {
        action = state.action = value;
        showPlan();
        update(progress());
      }),
  );
  showPlan();
  section.append(choices, result);
  return progress();
}

const interactiveActivities = {
  'money-foundations': {
    lesson: 0,
    title: 'Plan a sample paycheck',
    scenario: 'Your take-home pay is $640. Before the next payday, you owe $320 for rent, $55 for groceries, and $35 for transportation. Plan how to use the $230 left over.',
    render: budgetPractice,
  },
  'investing-basics': {
    lesson: 1,
    title: 'Compare five and ten years',
    scenario: 'Change the monthly deposit or annual rate. Both examples use the same settings, so you can isolate what five extra years change.',
    render: compoundingPractice,
  },
  'build-discipline': {
    lesson: 0,
    title: 'Build a plan you can repeat',
    scenario: 'Pick an action you can repeat after something you already do. Compare it with a version that fits a busy day.',
    render: disciplinePractice,
  },
};

export function renderPractice(container, course, lessonIndex, { onChange } = {}) {
  if (!container) return;
  container.hidden = true;
  container.replaceChildren();

  const id = course?.id;
  const custom = Object.hasOwn(interactiveActivities, id) ? interactiveActivities[id] : undefined;
  const choice = Object.hasOwn(choiceActivities, id) ? choiceActivities[id] : undefined;
  const activity = custom ?? choice;
  if (!activity || (activity.lesson ?? 0) !== lessonIndex) {
    onChange?.(0);
    return;
  }

  const key = STORAGE_PREFIX + id + ':' + lessonIndex;
  const state = { ...load(key) };
  const section = activitySection(container, activity.title, activity.scenario);
  const update = (value) => {
    save(key, state);
    onChange?.(value);
  };
  const value = custom ? custom.render(section, state, update) : choicePractice(section, choice, state, update);
  container.hidden = false;
  onChange?.(value);
}
