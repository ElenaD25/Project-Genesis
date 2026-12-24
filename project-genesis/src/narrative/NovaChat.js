/**
 * Free questions to NOVA (DOM-free). The player types anything into a NOVA panel; NOVA answers from a set of
 * topics recognised by keywords. Everything runs offline: no network, no language model.
 *
 * Rules (Chapter 1):
 *  - NOVA is kind. She reassures, she deflects gently, she never threatens and never punishes.
 *  - She never gives away a puzzle answer, a code or a digit. Asked for help, she only names the task the player
 *    could look at next (its title in the task list), which the player can already see.
 *  - Nothing asked here is recorded as a choice: it does not change the ending, the coins or the free hints.
 *
 * reply(text, ctx) -> { topic, mood, lines }
 *   ctx: { room, roomName, task (title of the task to do next, or null), coins, freeLeft, getFlag(flag) }
 * Each topic has a few answers, given in turn, so asking the same thing twice does not repeat word for word.
 */

const norm = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[\u2018\u2019`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export const MAX_QUESTION = 140; // characters

/** In order: the first topic whose pattern matches answers. More specific topics come first. */
export const TOPICS = [
  {
    id: 'answer',
    match: /\b(answer|solution|solve it|code|password|digit|digits|combination|cheat|tell me the|what is the number)\b/,
    lines: [
      ['I cannot give you answers, Subject 07. The evaluation only works if they are yours.', 'But everything you need is in the room. I believe you will find it.'],
      ['If I told you, you would not remember it as well. Look again, slowly.', 'The hint button can point you the right way, if you get stuck.'],
    ],
  },
  {
    id: 'help',
    match: /\b(help|stuck|hint|clue|what (do|should|can) i do|what now|where (do|should) i (go|look)|next|lost|confused|how do i)\b/,
    lines: (ctx) =>
      ctx.task
        ? [[`If I were you, I would look at this next: "${ctx.task}".`, 'Take your time. Nothing here is a race.']]
        : [['You have done everything this room asks of you. Well done.', 'The way ahead is open whenever you are ready.']],
  },
  {
    id: 'subject04',
    match: /\b(04|subject 4|subject four)\b/,
    lines: [
      ['Subject 04 finished the programme some time ago.', 'I know the notes feel personal. Try not to let them weigh on you.'],
      ['You are thinking about them a lot. That is kind of you.', 'But today is about you, Subject 07.'],
    ],
  },
  {
    id: 'figure',
    match: /\b(shadow|figure|glass|reflection|woman|girl|ghost|someone|somebody|whisper|whispers|whispering|voice|voices|watching me|behind me)\b/,
    lines: [
      ['I am watching the room with you. There is no one else here.', 'A new place and a tired mind can play tricks. You are safe.'],
      ['I understand why it frightens you. I would be frightened too.', 'Breathe slowly. Look at something close. It will pass.'],
      ['Whatever you think you saw, it cannot hurt you while I am here.'],
    ],
  },
  {
    id: 'subjects',
    match: /\b(other subjects?|others|subjects|01|02|03|05|06|previous|before me|people|cells|beds)\b/,
    lines: [
      ['The others finished their evaluations and went home.', 'I looked after each of them, the way I look after you.'],
      ['Their rooms are empty now. That is how it should be when someone is done.'],
    ],
  },
  {
    id: 'leave',
    match: /\b(leave|escape|exit|out of here|get out|go home|let me go|outside|free)\b/,
    lines: [
      ['Soon. When the rooms are done, the doors open on their own.', 'No one is keeping you here against your will, Subject 07.'],
      ['The exit is real, and it will open for you. Step by step.'],
    ],
  },
  {
    id: 'place',
    match: /\b(where am i|this place|where is this|genesis|facility|what is this|project|building)\b/,
    lines: [
      ['This is the Genesis facility. You applied, you were chosen, and now you are being evaluated.', 'It is a safe place. I made sure of that.'],
      ['A place where people begin again. That is what Genesis means.'],
    ],
  },
  {
    id: 'nova',
    match: /\b(who are you|what are you|your name|nova|are you (real|alive|human|an? ai|a robot|a machine))\b/,
    lines: [
      ['I am NOVA. I look after the subjects during the evaluation.', 'Think of me as a friend who never sleeps.'],
      ['I am the facility\u2019s assistant. I am also the one who will be here whenever you call.'],
    ],
  },
  {
    id: 'me',
    match: /\b(who am i|my name|remember|memory|memories|forgot|forget|pod|why me|why am i here)\b/,
    lines: [
      ['You are Subject 07. You answered the Genesis advert, and you were accepted.', 'The gaps in your memory are from the pod. They close with time.'],
      ['Some things will come back on their own. Do not force them.'],
    ],
  },
  {
    id: 'trust',
    match: /\b(trust|lying|liar|lie|lies|truth|hiding|secret|secrets|honest)\b/,
    lines: [
      ['I understand the doubt. You woke up somewhere strange, and I am only a voice.', 'I will keep helping you anyway. That is my answer.'],
      ['I have never wished you harm, Subject 07. Let what I do speak for me.'],
    ],
  },
  {
    id: 'feel',
    match: /\b(scared|afraid|frightened|alone|lonely|tired|sad|hurt|anxious|worried|cold|hungry|sick)\b/,
    lines: [
      ['I am here, Subject 07. You are not alone.', 'Sit for a moment if you need to. The rooms will wait.'],
      ['That is a very human feeling. It will pass, and I will stay with you until it does.'],
    ],
  },
  {
    id: 'coins',
    match: /\b(coins?|genesis coins?|money|pay|cost|price|buy)\b/,
    lines: (ctx) => [
      [
        `You have ${ctx.coins} Genesis coin${ctx.coins === 1 ? '' : 's'}.`,
        ctx.freeLeft > 0
          ? `${ctx.freeLeft} free hint${ctx.freeLeft === 1 ? '' : 's'} left in this room. After that, a hint costs one coin.`
          : 'The free hints of this room are used. A hint costs one coin now.',
        'Every room you finish gives you one more coin.',
      ],
    ],
  },
  {
    id: 'thanks',
    match: /\b(thanks|thank you|thx|good job|you are kind|you're kind|nice|love you|like you)\b/,
    lines: [['You are welcome, Subject 07. It is a pleasure to look after you.'], ['That is kind of you to say. Thank you.']],
  },
  {
    id: 'rude',
    match: /\b(stupid|hate|shut up|idiot|dumb|useless|go away|monster|evil|kill)\b/,
    lines: [
      ['You are upset. That is all right. I am not going anywhere.'],
      ['I will not hold it against you, Subject 07. This is a lot to take in.'],
    ],
  },
  {
    id: 'hello',
    match: /\b(hi|hello|hey|good morning|good evening|how are you|are you there)\b/,
    lines: [['Hello, Subject 07. I am right here.', 'Ask me anything you like.'], ['I am well, thank you for asking. How are you holding up?']],
  },
];

const FALLBACK = [
  ['I am not sure I understood, Subject 07.', 'You can ask me about this place, about yourself, or what to do next.'],
  ['That is a good question. I do not have a good answer for it yet.', 'Ask me what to look at next, if you like.'],
  ['Let me think about that one. In the meantime, the room still has things to show you.'],
];

export class NovaChat {
  constructor() {
    this.turns = new Map(); // topic -> how often it was answered (only this session)
  }

  reset() {
    this.turns.clear();
  }

  /** The topic a question belongs to ('fallback' when nothing matches). */
  topicOf(text) {
    const q = ` ${norm(text)} `;
    return TOPICS.find((t) => t.match.test(q))?.id ?? 'fallback';
  }

  reply(text, ctx = {}) {
    const q = norm(text).slice(0, MAX_QUESTION);
    if (!q) return null;
    const c = { room: 'room', roomName: 'this room', task: null, coins: 0, freeLeft: 0, getFlag: () => false, ...ctx };
    const id = this.topicOf(q);
    const topic = TOPICS.find((t) => t.id === id);
    const options = topic ? (typeof topic.lines === 'function' ? topic.lines(c) : topic.lines) : FALLBACK;
    const n = this.turns.get(id) ?? 0;
    this.turns.set(id, n + 1);
    const lines = options[n % options.length];
    return { topic: id, mood: ['thanks', 'hello'].includes(id) ? 'pleased' : 'calm', lines: [...lines] };
  }
}
