// 별빛 아레나 — 초등 3~6학년 교과 퀴즈 은행 (32문항 + 1줄 해설 + 중복 방지 셔플 덱 + 과목 필터)
window.Starlight = window.Starlight || {};

window.Starlight.QuizBank = (() => {
  const STORAGE_KEY = 'starlight_arena_custom_quizzes_v2';

  const DEFAULT_QUIZZES = [
    // 수학 (8문항)
    { subject: '수학', question: '7 × 8의 값은 얼마일까요?', choices: ['54', '56', '63', '64'], answer: 1, explain: '7이 8개 모이면 56이에요!' },
    { subject: '수학', question: '삼각형의 세 내각의 크기를 모두 더하면 몇 도일까요?', choices: ['90도', '120도', '180도', '360도'], answer: 2, explain: '어떤 모양의 삼각형이든 세 각의 합은 항상 180도예요!' },
    { subject: '수학', question: '1/2 + 1/4 을 계산하면 얼마일까요?', choices: ['2/6', '3/4', '2/4', '5/4'], answer: 1, explain: '1/2을 통분하면 2/4이므로 2/4 + 1/4 = 3/4예요!' },
    { subject: '수학', question: '가로가 9cm, 세로가 5cm인 직사각형의 넓이는?', choices: ['14㎠', '28㎠', '45㎠', '54㎠'], answer: 2, explain: '직사각형의 넓이 = 가로 × 세로 = 9 × 5 = 45㎠예요!' },
    { subject: '수학', question: '48 ÷ 6의 몫은 얼마일까요?', choices: ['6', '7', '8', '9'], answer: 2, explain: '6 × 8 = 48이므로 몫은 8이에요!' },
    { subject: '수학', question: '한 변의 길이가 7cm인 정사각형의 둘레는?', choices: ['14cm', '21cm', '28cm', '49cm'], answer: 2, explain: '정사각형은 네 변의 길이가 모두 같아 7 × 4 = 28cm예요!' },
    { subject: '수학', question: '0.7 + 0.5 를 계산하면 얼마일까요?', choices: ['1.1', '1.2', '1.3', '0.12'], answer: 1, explain: '0.1이 7개와 5개가 모이면 12개, 즉 1.2예요!' },
    { subject: '수학', question: '12와 18의 최대공약수는 얼마일까요?', choices: ['3', '4', '6', '9'], answer: 2, explain: '12와 18을 모두 나누어떨어지게 하는 가장 큰 수는 6이에요!' },

    // 과학 (7문항)
    { subject: '과학', question: '식물이 빛을 받아 양분을 스스로 만드는 작용은?', choices: ['증산 작용', '광합성', '호흡 작용', '소화 작용'], answer: 1, explain: '식물의 잎은 햇빛·물·이산화탄소로 양분을 만드는 광합성을 해요!' },
    { subject: '과학', question: '태양계에서 가장 크기가 큰 행성은 무엇일까요?', choices: ['지구', '화성', '토성', '목성'], answer: 3, explain: '목성은 지름이 지구의 약 11배나 되는 가장 큰 가스 행성이에요!' },
    { subject: '과학', question: '물이 끓어서 수증기로 변하는 현상은 무엇일까요?', choices: ['기화', '응고', '융해', '액화'], answer: 0, explain: '액체가 기체로 변하는 상태 변화를 기화라고 해요!' },
    { subject: '과학', question: '자석의 같은 극(N극과 N극)을 가까이 대면 어떻게 될까요?', choices: ['서로 밀어낸다', '서로 끌어당긴다', '아무 변화 없다', '전기가 사라진다'], answer: 0, explain: '자석은 같은 극끼리 밀어내고, 다른 극끼리 끌어당겨요!' },
    { subject: '과학', question: '사람의 몸에서 펌프처럼 온몸으로 혈액을 보내는 기관은?', choices: ['위', '폐', '심장', '간'], answer: 2, explain: '심장은 쉬지 않고 펌프질해 온몸에 혈액을 순환시켜요!' },
    { subject: '과학', question: '지구가 스스로 한 바퀴 도는 운동(낮과 밤의 원인)은?', choices: ['공전', '자전', '진동', '대류'], answer: 1, explain: '지구가 하루에 한 바퀴씩 자전하면서 낮과 밤이 생겨요!' },
    { subject: '과학', question: '식물의 뿌리에서 흡수한 물이 잎까지 올라가는 통로는?', choices: ['줄기', '꽃잎', '열매', '씨앗'], answer: 0, explain: '줄기 속 물관을 따라 뿌리에서 흡수한 물이 잎까지 올라가요!' },

    // 국어 (5문항)
    { subject: '국어', question: '다음 중 맞춤법이 바르게 쓰인 말은 무엇일까요?', choices: ['금새', '금세', '어떻해', '몇일'], answer: 1, explain: '‘금시에’가 줄어든 말이라 ‘금세’가 바른 표기예요! (어떡해·며칠)' },
    { subject: '국어', question: '“가는 말이 고와야 (   ) 말이 곱다.” 빈칸에 알맞은 말은?', choices: ['듣는', '오는', '쓰는', '읽는'], answer: 1, explain: '내가 먼저 고운 말을 써야 상대방도 고운 말로 돌려준다는 속담이에요!' },
    { subject: '국어', question: '‘사과를 깎다’에서 ‘깎다’와 소리가 같은 낱말이 아닌 것은?', choices: ['감기를 앓다', '가격을 깎다', '연필을 깎다', '손톱을 깎다'], answer: 0, explain: '‘앓다’는 [알타], ‘깎다’는 [깍따]로 소리가 달라요!' },
    { subject: '국어', question: '글쓴이의 생각이나 주장을 근거를 들어 설득하는 글은?', choices: ['기행문', '논설문', '동시', '일기'], answer: 1, explain: '주장과 알맞은 근거를 들어 읽는 이를 설득하는 글을 논설문이라 해요!' },
    { subject: '국어', question: '“티끌 모아 (   )” 속담의 빈칸에 들어갈 말은?', choices: ['바다', '태산', '하늘', '강물'], answer: 1, explain: '작은 것도 꾸준히 모으면 큰 산(태산)처럼 커진다는 뜻이에요!' },

    // 사회 (6문항)
    { subject: '사회', question: '대한민국의 국화는 무엇일까요?', choices: ['진달래', '개나리', '무궁화', '벚꽃'], answer: 2, explain: '무궁화는 끝없이 피고 지는 우리나라의 상징 꽃이에요!' },
    { subject: '사회', question: '한글(훈민정음)을 창제하신 조선의 임금님은 누구일까요?', choices: ['태조', '세종대왕', '정조', '영조'], answer: 1, explain: '세종대왕께서 백성을 사랑하는 마음으로 1443년에 훈민정음을 만드셨어요!' },
    { subject: '사회', question: '우리나라에서 해가 가장 먼저 뜨는 동쪽 끝 섬은?', choices: ['제주도', '강화도', '독도', '거제도'], answer: 2, explain: '독도는 경상북도 울릉군에 속한 우리나라 가장 동쪽의 소중한 섬이에요!' },
    { subject: '사회', question: '민주주의에서 국민이 대표를 뽑는 가장 중요한 방법은?', choices: ['추첨', '선거(투표)', '달리기', '가위바위보'], answer: 1, explain: '국민이 직접 참여해 대표를 뽑는 선거는 민주주의의 꽃이에요!' },
    { subject: '사회', question: '임진왜란 때 거북선을 이끌고 나라를 지킨 장군님은?', choices: ['강감찬', '을지문덕', '이순신', '김유신'], answer: 2, explain: '이순신 장군님은 한산도 대첩·명량 대첩 등에서 나라를 지켜내셨어요!' },
    { subject: '사회', question: '법률을 만들고 예산을 심의하는 대한민국의 국가 기관은?', choices: ['국회', '법원', '경찰청', '기상청'], answer: 0, explain: '국민이 뽑은 국회의원들이 모여 법을 만드는 곳이 국회예요!' },

    // 영어 (4문항)
    { subject: '영어', question: '영어 단어 "Library"의 뜻은 무엇일까요?', choices: ['박물관', '도서관', '체육관', '운동장'], answer: 1, explain: 'Library(라이브러리)는 책을 읽고 빌리는 도서관이에요!' },
    { subject: '영어', question: '영어 단어 "Brave"의 뜻으로 알맞은 것은?', choices: ['용감한', '졸린', '차가운', '배고픈'], answer: 0, explain: 'Brave(브레이브)는 ‘용감한’이라는 뜻의 형용사예요!' },
    { subject: '영어', question: '영어 단어 "Together"의 뜻은 무엇일까요?', choices: ['혼자서', '함께', '내일', '천천히'], answer: 1, explain: 'Together(투게더)는 ‘함께, 같이’라는 뜻이에요!' },
    { subject: '영어', question: '“만나서 반가워!”를 영어로 바르게 말한 것은?', choices: ['See you later!', 'Nice to meet you!', 'Good night!', 'Thank you!'], answer: 1, explain: '처음 만났을 때 “Nice to meet you!”라고 인사해요!' },

    // 안전·상식 (2문항)
    { subject: '상식', question: '화재 경보가 울렸을 때 가장 바른 대피 행동은?', choices: ['엘리베이터를 탄다', '젖은 수건으로 입과 코를 막고 낮은 자세로 대피한다', '책상 아래에서 기다린다', '가방을 챙기러 돌아간다'], answer: 1, explain: '연기는 위로 올라가므로 젖은 수건으로 코·입을 막고 낮게 계단으로 대피해요!' },
    { subject: '상식', question: '올림픽 오륜기의 고리는 모두 몇 개일까요?', choices: ['3개', '4개', '5개', '6개'], answer: 2, explain: '오륜기의 5개 고리는 세계 5대륙의 화합과 우정을 상징해요!' }
  ];

  const EXPLAIN_MAP = new Map(DEFAULT_QUIZZES.map((q) => [q.question, q.explain]));

  let quizzes = load();
  let deckBySubject = new Map();
  let lastPickedQuestion = null;

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map((q) => ({
            ...q,
            explain: q.explain || EXPLAIN_MAP.get(q.question) || ''
          }));
        }
      }
    } catch (e) { /* ignore */ }
    return DEFAULT_QUIZZES.map((q) => ({ ...q, choices: [...q.choices] }));
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(quizzes));
    } catch (e) { /* ignore */ }
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function clearDecks() {
    deckBySubject.clear();
  }

  return {
    getAll() {
      return quizzes;
    },
    getSubjects() {
      const set = new Set(['전체']);
      quizzes.forEach((q) => { if (q.subject) set.add(q.subject); });
      return Array.from(set);
    },
    // 중복 방지 셔플 덱: 한 바퀴 다 돌기 전까지 같은 문제 반복 없음 + 덱 리필 경계 중복 차단!
    pickRandom(subjectFilter = '전체') {
      const key = subjectFilter && subjectFilter !== '전체' ? subjectFilter : '전체';
      let deck = deckBySubject.get(key);
      if (!deck || deck.length === 0) {
        let pool = key !== '전체' ? quizzes.filter((q) => q.subject === key) : quizzes;
        if (pool.length === 0) pool = quizzes;
        if (pool.length === 0) return DEFAULT_QUIZZES[0];
        deck = shuffle(pool);
        if (deck.length > 1 && deck[deck.length - 1].question === lastPickedQuestion) {
          const swap = deck.pop();
          deck.unshift(swap);
        }
        deckBySubject.set(key, deck);
      }
      const picked = deck.pop();
      lastPickedQuestion = picked.question;
      return picked;
    },
    addQuiz(item) {
      quizzes.unshift({
        subject: (item.subject || '우리반').trim(),
        question: item.question.trim(),
        choices: item.choices.map((c) => c.trim()),
        answer: Math.max(0, Math.min(3, Number(item.answer) || 0)),
        explain: (item.explain || '').trim()
      });
      clearDecks();
      save();
    },
    removeQuiz(index) {
      if (quizzes.length <= 1) return false;
      quizzes.splice(index, 1);
      clearDecks();
      save();
      return true;
    },
    resetDefaults() {
      quizzes = DEFAULT_QUIZZES.map((q) => ({ ...q, choices: [...q.choices] }));
      clearDecks();
      save();
    }
  };
})();
