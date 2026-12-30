/* Static written content for Glow Up 2027: motivation lines, prompts, challenges,
   the training program and the stretch routine. All original. */

/* ---------- Daily motivation (rotates by day) ---------- */
export const MOTIVATION = [
  "You're not starting over. You're starting stronger.",
  "Being a good friend and protecting your peace can both be true.",
  "Every rep is a vote for the guy you're becoming.",
  "Eat like you mean it. Muscle is built in the kitchen too.",
  "You don't need closure from anyone. You can write your own.",
  "Lock in quietly. Let 2027 do the talking.",
  "Confidence isn't a mood. It's a receipt from promises you kept to yourself.",
  "Some days the win is just showing up. Show up.",
  "You can care about her and still choose you.",
  "Skinny isn't a sentence. It's a starting point.",
  "Protein first. Feelings second. Then homework.",
  "The version of you in December 2027 is counting on today.",
  "Real friends don't keep score. Neither should your heart.",
  "Discipline is just self-respect on a schedule.",
  "You're allowed to outgrow a hope without losing the person.",
  "Heavy things get lighter when you lift them often. Same with feelings.",
  "Nobody is coming to make you confident. Go get it.",
  "One good day doesn't change everything. A hundred of them do.",
  "Waiting is a hobby. Building is a life. Pick building.",
  "Your future self is not impressed by excuses. Only by reps.",
  "Grades, gains, and peace of mind. That's the whole plan.",
  "Small plates of rice won't build big shoulders. Eat up.",
  "It's okay that it stings. It just doesn't get to steer.",
  "You get to be the friend she can count on and the guy who doesn't wait around.",
  "Stand up straight. You're becoming someone worth looking up to.",
  "Progress photos feel pointless until the day they don't.",
  "Study like the scholarship is already yours.",
  "You can't control how she feels. You can control your bench press.",
  "Drink your water. Glow-ups are mostly boring habits done daily.",
  "Talk to one new person today. Nobody's judging as hard as you think.",
  "Respect yourself enough to stop auditioning for a role.",
  "Calm is a flex.",
  "Do the thing tired. Tired still counts.",
  "Junior year is the year that changes the story. Write it well.",
  "Hope can be redirected. Point it at yourself.",
  "Strong body, clear head, kind heart. Build all three.",
  "You don't have to be over it. You just have to keep moving.",
  "Missing a day is human. Missing two is a pattern. Don't start one.",
  "Every dal, every roti, every scoop counts toward the bulk.",
  "Be the kind of friend you'd want, then go live your life.",
  "Your worth was never up for a vote.",
  "Sleep is a free supplement. Take it.",
  "The weights don't care about your bad day. That's why they help.",
  "Make 2027 the year you stopped waiting for permission.",
  "You can't text your way into feeling better. You can train your way there.",
  "Somebody out there is going to be lucky to meet the 2027 you.",
  "Fall in love with getting 1% better. It loves you back.",
  "The best comeback is just a good life.",
  "Be proud of how you handle hard things. You're handling this.",
  "Canvas due dates don't care about your mood. Knock one out now.",
  "Eat when you're not hungry. That's the bulk life.",
  "Smile at someone today. Practice is how confidence happens.",
  "A friendship can stay. The what-ifs can go.",
  "You are not behind. You're right on time for your own story.",
  "Showing up for yourself is never wasted.",
  "Gains are slow. So is healing. Both are real.",
  "Win the morning, and the day starts on your side.",
  "Become someone you'd want in your corner.",
  "The gym is where you prove the voice in your head wrong.",
  "Let the stings meter drop and the bench press climb.",
  "Your 'why' is bigger than one hard evening. Remember it.",
  "Track the food, trust the process, take the photo.",
  "Be loyal to your goals the way you're loyal to your friends.",
  "Twelve months from now, you'll be glad you started tonight.",
  "Confidence is built in reps, not in one big moment.",
  "Lock in. Not out of anger. Out of respect for yourself.",
  "Your peace is not negotiable. Neither is leg day.",
  "You're doing better than the version of you who almost quit.",
];

/* ---------- Lock-in mode lines ---------- */
export const LOCKIN_LINES = [
  "You don't have to feel like it. You just have to start. Five minutes, then decide.",
  "The guy you want to be doesn't skip because it's hard. He goes because it's hard.",
  "Tired is temporary. The streak is earned. Don't hand it back for nothing.",
  "Nobody will clap for this workout. That's exactly why it builds character.",
  "Turn the feeling into fuel. Leave it on the bar.",
  "Bad mood? Perfect. Lifting heavy things is the best therapy that's free.",
  "Future you is watching this decision. Make him proud.",
  "Just do the warm-up. Momentum will handle the rest.",
];

/* ---------- Journal prompts (rotate by day, shuffle allowed) ---------- */
export const JOURNAL_PROMPTS = [
  "What's one thing you did today that the old you wouldn't have?",
  "What felt heavy today, and what made it lighter?",
  "Write about a moment today you felt proud of yourself.",
  "What do you want people to notice about you in 2027?",
  "What's one thing you're grateful for in your friendship with her, without wanting more?",
  "Describe your ideal day one year from now.",
  "What drained your energy today? What gave it back?",
  "What would you tell a friend going through what you're going through?",
  "What's a fear you could face this week in a small way?",
  "Which habit is getting easier? Which one still feels hard?",
  "Who made you laugh today?",
  "Write three things you like about yourself that have nothing to do with anyone else.",
  "What did you learn at school today that actually interested you?",
  "How did your body feel in the gym today?",
  "If the sting was a weather report today, what would it be?",
  "What boundary did you keep, or wish you had kept, today?",
  "What does 'locked in' mean to you this week?",
  "What are you looking forward to this weekend?",
  "Describe a moment you felt confident, even for a second.",
  "What's something you're ready to let go of?",
  "What does a good friend do? Did you do that today, including for yourself?",
  "What would make tomorrow a 10/10?",
  "Write down a win nobody else saw.",
  "What are you hungry for in 2027, besides food?",
  "What's one thing you'd do if you weren't worried about looking awkward?",
  "Who do you want to get closer to as a friend this year?",
  "What's a song that matches your mood today, and why?",
  "Where did you choose discipline over comfort today?",
  "What does respecting yourself look like tomorrow?",
  "Free write: whatever's on your mind. No rules.",
];

/* ---------- Moods ---------- */
export const MOODS = [
  { v: 1, e: "😞", label: "Rough" },
  { v: 2, e: "😕", label: "Meh" },
  { v: 3, e: "😐", label: "Okay" },
  { v: 4, e: "🙂", label: "Good" },
  { v: 5, e: "😄", label: "Great" },
];

/* ---------- Confidence: weekly challenges (by week number) ---------- */
export const WEEKLY_CHALLENGES = [
  "Ask a question in every class at least once this week.",
  "Hold eye contact and say 'thanks' to every cashier or server you meet.",
  "Sit with someone new at lunch one day this week.",
  "Compliment three different people on something specific.",
  "Join or try one club, team practice, or after-school thing you've never been to.",
  "Post nothing, compare nothing: a no-scrolling-comparison week.",
  "Start a conversation with a classmate about something other than school.",
  "Introduce yourself to someone at the gym, even just a nod and 'what's up'.",
  "Speak up with one idea in a group project or club meeting.",
  "Plan one hangout yourself instead of waiting to be invited.",
  "Wear the outfit you like but usually 'save'. Own it all week.",
  "Ask a teacher for feedback on your work face to face.",
  "Call (not text) one friend or family member just to catch up.",
  "Say yes to one invite you'd normally skip.",
  "Walk tall: shoulders back, phone in pocket, every time you walk the halls.",
  "Help someone with something you're good at (homework, a game, a lift).",
  "Tell a friend one thing you appreciate about them.",
  "Order your own food and ask one question about the menu.",
  "Introduce two people who don't know each other.",
  "Share something you made (code, art, a project) with one person.",
];

/* ---------- Confidence: daily social challenge ladder (levels up) ---------- */
export const SOCIAL_LADDER = [
  {
    level: 1, name: "Warm up",
    items: [
      "Say hi to someone new today.",
      "Smile and nod at three people in the hallway.",
      "Say 'good morning' to a teacher by name.",
      "Thank someone and make eye contact while you do it.",
      "Ask someone how their day is going and actually listen.",
    ],
  },
  {
    level: 2, name: "Small talk",
    items: [
      "Ask a classmate a question about their weekend.",
      "Give someone a specific compliment (shoes, an answer in class, a goal).",
      "Ask someone for a recommendation: a show, a song, a game.",
      "Start a two-minute conversation with someone you barely know.",
      "Ask someone at lunch what they're into lately.",
    ],
  },
  {
    level: 3, name: "Real talk",
    items: [
      "Share something about yourself you usually keep quiet (a project, a hobby).",
      "Ask a follow-up question three times in one conversation.",
      "Join a group conversation that's already going.",
      "Tell a story from your week to someone new.",
      "Swap socials or numbers with a classmate for a project or game.",
    ],
  },
  {
    level: 4, name: "Lead",
    items: [
      "Suggest a plan to one person: study session, gym, or food after school.",
      "Speak up first when a group is deciding something.",
      "Invite someone new to sit or work with you.",
      "Volunteer an answer or idea in front of the whole class.",
      "Start a group chat for a project or study group.",
    ],
  },
  {
    level: 5, name: "Host",
    items: [
      "Invite a group to hang out this weekend.",
      "Organize a pickup game, gaming night, or study group.",
      "Bring two friend groups together for food.",
      "Plan a group gym session or run.",
      "Host a small get-together or watch party.",
    ],
  },
];
export const SOCIAL_PER_LEVEL = 5; // challenges completed to level up

/* ---------- Conversation starters deck ---------- */
export const STARTERS = [
  "What's the best thing that happened to you this week?",
  "If you could master one skill overnight, what would it be?",
  "What's a show everyone should watch but nobody talks about?",
  "What song have you had on repeat lately?",
  "What's your go-to order at Taco Bell?",
  "If you could live in any city for a year, where?",
  "What's a game you could play for hours?",
  "What's the most useless talent you have?",
  "What class would you actually take for fun?",
  "Best food you've ever had? Where was it?",
  "What are you looking forward to this summer?",
  "If you started a YouTube channel, what would it be about?",
  "What's something you changed your mind about this year?",
  "Pineapple on pizza: yes or no, and defend it.",
  "What's the last thing that made you laugh really hard?",
  "Who's someone you look up to, and why?",
  "What's a goal you have for this year?",
  "What app do you use the most, honestly?",
  "If you could have dinner with anyone, alive or not, who?",
  "What's the weirdest food combo you secretly like?",
  "Morning person or night person?",
  "What's something you're weirdly good at?",
  "What's the best concert or event you've been to?",
  "If you won $10,000 tomorrow, first thing you'd do?",
  "What's a movie you can rewatch forever?",
  "What's your dream job, ignoring money?",
  "What's a hobby you want to try but haven't?",
  "Cats or dogs, and what's the story behind it?",
  "What's the best advice anyone's given you?",
  "What would your perfect Saturday look like?",
  "Which fictional world would you want to live in?",
  "What's something that's overrated?",
  "What's something that's underrated?",
  "What's a place near here everyone should try?",
  "What's your favorite thing about this time of year?",
  "If you could instantly speak another language, which one?",
  "What's the best thing you've built or made?",
  "Who's the funniest person you know?",
  "What's a tradition your family has that you love?",
  "Sneakers, gaming setup, or gym gear: where does your money go?",
  "What's something you're proud of that nobody asks about?",
  "What would you do with an extra hour every day?",
  "Which sport would you be pro at if you trained from age five?",
  "What's on your bucket list for before graduation?",
];

/* ---------- Stings meter copy ---------- */
export const STING_COPY = {
  high: [
    "It hurts today. That's not weakness, that's caring. Be gentle with yourself and keep the routine.",
    "Heavy day. Do one small thing for future you: water, a walk, or a set.",
  ],
  mid: [
    "Some sting, still standing. That's progress you can't see yet.",
    "Middle of the road. Keep the habits steady and let time do its part.",
  ],
  low: [
    "Lighter today. Notice that. You're doing the work.",
    "Barely there. This is what moving forward feels like.",
  ],
  falling: "Your trend is going down. The healing is real, even on days it doesn't feel like it.",
  rising: "It's been stinging more lately. That happens. Use the Pause button when you need it.",
  flat: "Steady lately. Keep showing up for yourself.",
};

/* ---------- Moving-on rules shown on the Pause screen ---------- */
export const PAUSE_RULES = [
  "Be the friend you'd want: kind, honest, present.",
  "Don't wait on 'maybe'. Live like the answer is already no, and be okay.",
  "Don't send anything you'd be embarrassed to read tomorrow.",
  "Feelings are allowed. Late-night essays are not.",
  "Spend your energy on people who choose you back.",
];

/* ---------- Training: beginner 3-day full-body bulk ----------
   Each exercise: id, name, sets, reps, rest, home alternative, bw = bodyweight (log reps). */
export const PROGRAM = {
  A: {
    name: "Full Body A", focus: "Squat + push",
    exercises: [
      { id: "goblet-squat", name: "Goblet Squat", sets: 3, reps: "8–12", home: "Bodyweight squat (slow, 3s down)" },
      { id: "bench-press", name: "Dumbbell Bench Press", sets: 3, reps: "8–12", home: "Push-ups (feet elevated when easy)" },
      { id: "db-row", name: "One-Arm Dumbbell Row", sets: 3, reps: "10–12 / arm", home: "Backpack row (books in a bag)" },
      { id: "ohp", name: "Dumbbell Shoulder Press", sets: 3, reps: "8–12", home: "Pike push-ups" },
      { id: "db-curl", name: "Dumbbell Curl", sets: 2, reps: "10–15", home: "Backpack curls" },
      { id: "plank", name: "Plank", sets: 3, reps: "30–60 s", home: "Plank", bw: true, unit: "s" },
    ],
  },
  B: {
    name: "Full Body B", focus: "Hinge + pull",
    exercises: [
      { id: "rdl", name: "Dumbbell Romanian Deadlift", sets: 3, reps: "8–12", home: "Single-leg hip hinge / backpack RDL" },
      { id: "incline-press", name: "Incline Dumbbell Press", sets: 3, reps: "8–12", home: "Decline push-ups (feet on bed)" },
      { id: "lat-pulldown", name: "Lat Pulldown", sets: 3, reps: "8–12", home: "Doorframe or table rows" },
      { id: "lunge", name: "Walking Lunges", sets: 3, reps: "10 / leg", home: "Reverse lunges" },
      { id: "lateral-raise", name: "Lateral Raise", sets: 3, reps: "12–15", home: "Water-bottle lateral raises" },
      { id: "dips", name: "Bench Dips", sets: 2, reps: "10–15", home: "Chair dips", bw: true },
    ],
  },
  C: {
    name: "Full Body C", focus: "Legs + upper volume",
    exercises: [
      { id: "leg-press", name: "Leg Press (or Barbell Squat)", sets: 3, reps: "10–12", home: "Bulgarian split squat (chair)" },
      { id: "flat-press-2", name: "Machine Chest Press", sets: 3, reps: "10–12", home: "Push-ups (slow tempo)" },
      { id: "cable-row", name: "Seated Cable Row", sets: 3, reps: "10–12", home: "Towel row around a pole" },
      { id: "hip-thrust", name: "Hip Thrust", sets: 3, reps: "10–12", home: "Glute bridge (single-leg when easy)" },
      { id: "hammer-curl", name: "Hammer Curl", sets: 2, reps: "10–15", home: "Backpack hammer curls" },
      { id: "knee-raise", name: "Hanging Knee Raise", sets: 3, reps: "10–15", home: "Lying leg raises", bw: true },
    ],
  },
};
export const PROGRAM_NOTES = [
  "Add 5 lb (or 1–2 reps) when you hit the top of the rep range on every set.",
  "Rest 90 seconds between sets. Leave 1–2 reps in the tank; form first.",
  "Train 3 days a week with a rest day between (e.g., Mon / Wed / Fri).",
  "Bulking: eat in a surplus every day, rest days included. Aim for your protein goal.",
];

/* ---------- Rest-day stretch routine ---------- */
export const STRETCHES = [
  { name: "Cat–Cow", secs: 40, how: "On hands and knees. Inhale, drop the belly and look up; exhale, round the back. Move slowly." },
  { name: "World's Greatest Stretch", secs: 45, how: "Lunge forward, hand inside the front foot, rotate the other arm to the sky. Switch sides halfway." },
  { name: "Hip Flexor Stretch", secs: 40, how: "Half-kneel, squeeze the back glute and shift hips forward. Switch sides halfway." },
  { name: "Hamstring Stretch", secs: 40, how: "Sit with one leg straight, hinge from the hips toward your toes, back flat. Switch halfway." },
  { name: "Doorway Chest Stretch", secs: 35, how: "Forearms on a doorframe at shoulder height, step through gently until you feel the chest open." },
  { name: "Child's Pose", secs: 45, how: "Knees wide, sit back on your heels, reach your arms long and breathe into your back." },
];

/* ---------- Habit defaults ---------- */
export const DEFAULT_HABITS = [
  { id: "gym", name: "Gym / stretch", emoji: "🏋️", color: "#FFD60A", auto: "gym" },
  { id: "water", name: "Water", emoji: "💧", color: "#5AC8FA", auto: "water" },
  { id: "protein", name: "Protein goal", emoji: "🥛", color: "#FF6B6B", auto: "protein" },
  { id: "photo", name: "Progress photo", emoji: "📸", color: "#FF9F0A", auto: "photo" },
  { id: "journal", name: "Journal", emoji: "📓", color: "#BF5AF2", auto: "journal" },
  { id: "sleep", name: "Sleep 8h", emoji: "😴", color: "#7D7AFF", auto: null },
  { id: "study", name: "Study", emoji: "📚", color: "#30D158", auto: "study" },
];
export const HABIT_COLORS = ["#FF6B6B", "#FF9F0A", "#FFD60A", "#30D158", "#5AC8FA", "#0A84FF", "#7D7AFF", "#BF5AF2", "#FF375F", "#64D2FF", "#A2845E", "#E5E5EA"];
