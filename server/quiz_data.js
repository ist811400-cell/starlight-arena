// 서버용 초등 5~6학년 교과 퀴즈 은행 (1줄 해설 + 보기 셔플 + 중복 방지 덱 + 실시간 교사 커스터마이징)
const fs = require('fs');
const path = require('path');

const CUSTOM_FILE = path.join(__dirname, 'custom_quizzes.json');
const MAX_QUIZZES = 500;

const DEFAULT_QUIZZES = [
  // 국어 (45문항)
  {"subject":"국어","question":"관용 표현 \"발이 넓다\"의 뜻으로 알맞은 것은?","choices":["아는 사람이 많다","걷는 보폭이 넓다","신발 치수가 크다","달리기 속도가 빠르다"],"answer":0,"explain":"\"발이 넓다\"는 여러 방면에 사귀어 아는 사람이 많다는 뜻입니다."},
  {"subject":"국어","question":"관용 표현 \"입이 무겁다\"는 어떤 사람을 가리킬까요?","choices":["목소리가 굵고 낮은 사람","말을 아주 천천히 하는 사람","비밀을 잘 지키는 사람","음식을 많이 먹는 사람"],"answer":2,"explain":"\"입이 무겁다\"는 남의 비밀이나 들은 이야기를 함부로 퍼뜨리지 않는다는 뜻입니다."},
  {"subject":"국어","question":"관용 표현 \"귀가 얇다\"의 뜻으로 알맞은 것은?","choices":["소리를 아주 멀리서도 잘 듣는다","이어폰을 자주 낀다","추위를 쉽게 탄다","남의 말을 쉽게 믿고 잘 따른다"],"answer":3,"explain":"\"귀가 얇다\"는 남의 말에 쉽게 솔깃하여 판단이 흔들린다는 뜻입니다."},
  {"subject":"국어","question":"관용 표현 \"손에 땀을 쥐다\"는 어떤 상황일 때 쓰나요?","choices":["몹시 긴장될 때","운동을 막 끝냈을 때","열심히 청소를 할 때","날씨가 너무 더울 때"],"answer":0,"explain":"\"손에 땀을 쥐다\"는 경기나 영화가 너무 아슬아슬하여 긴장될 때 쓰는 표현입니다."},
  {"subject":"국어","question":"관용 표현 \"어깨가 무겁다\"가 나타내는 마음으로 알맞은 것은?","choices":["운동을 많이 해서 팔이 아프다","가방이 무거워서 힘들다","맡은 책임이 커서 부담스럽다","잠을 잘못 자서 뻐근하다"],"answer":2,"explain":"\"어깨가 무겁다\"는 중요한 일을 맡아 책임감을 크게 느낄 때 쓰는 표현입니다."},
  {"subject":"국어","question":"관용 표현 \"눈코 뜰 새 없다\"는 어떤 모습을 나타내나요?","choices":["졸음이 쏟아져 눈을 뜨기 힘든 모습","할 일이 없어 심심하게 시간을 보내는 모습","앞이 보이지 않을 만큼 안개가 짙은 모습","숨 돌릴 틈도 없이 몹시 바쁜 모습"],"answer":3,"explain":"\"눈코 뜰 새 없다\"는 다른 생각을 할 겨를이 없을 정도로 매우 바쁠 때 쓰는 표현입니다."},
  {"subject":"국어","question":"관용 표현 \"발등에 불이 떨어지다\"의 뜻으로 알맞은 것은?","choices":["일이 매우 급하게 닥치다","발이 뜨거워 빨리 뛰다","캠프파이어 가까이 서 있다","신발이 낡아 구멍이 나다"],"answer":0,"explain":"\"발등에 불이 떨어지다\"는 어떤 일이 매우 급박하게 닥쳤다는 뜻입니다."},
  {"subject":"국어","question":"관용 표현 \"바가지를 쓰다\"의 뜻으로 알맞은 것은?","choices":["머리에 모자 대신 바가지를 얹다","실제 값보다 비싸게 사다","물건을 원래 가격보다 훨씬 싸게 사다","남에게 잔소리를 심하게 하다"],"answer":1,"explain":"\"바가지를 쓰다\"는 실제 가치보다 비싼 값을 치르고 억울하게 손해를 본다는 뜻입니다."},
  {"subject":"국어","question":"관용 표현 \"시치미를 떼다\"의 뜻으로 알맞은 것은?","choices":["옷에 붙은 가격표를 떼어 내다","자신의 잘못을 솔직하게 바로 인정하다","약속 시간을 정확하게 지키다","알면서도 모르는 체하다"],"answer":3,"explain":"\"시치미를 떼다\"는 자신이 한 일이나 알고 있는 사실을 능청스럽게 모르는 척한다는 뜻입니다."},
  {"subject":"국어","question":"다음 상황에 가장 알맞은 관용 표현은? (\"어두운 골목길을 걷는데 갑자기 발밑에서 고양이가 튀어나와 정말 깜짝 놀랐다.\")","choices":["간 떨어질 뻔했다","간이 부었다","눈도 깜짝 안 했다","코가 높다"],"answer":0,"explain":"\"간 떨어지다\"는 매우 놀랐을 때 쓰는 표현입니다. 반대로 \"눈도 깜짝 안 하다\"는 전혀 놀라지 않고 태연할 때 씁니다."},
  {"subject":"국어","question":"다음 문맥에서 빈칸에 들어갈 가장 알맞은 관용 표현은? (\"친구들과 캠핑을 가고 싶은 ___, 감기에 걸려서 집에서 쉬기로 했다.\")","choices":["눈에 흙이 들어가지만","귀청이 떨어지지만","눈에 차지 않지만","마음은 굴뚝 같지만"],"answer":3,"explain":"\"마음은 굴뚝 같다\"는 어떤 일을 몹시 간절히 하고 싶거나 원한다는 뜻입니다."},
  {"subject":"국어","question":"다음 상황에 가장 알맞은 관용 표현은? (\"이미 두 친구가 크게 다투어 분위기가 험악한데, 옆에서 괜히 화를 더 돋우는 말을 보탰다.\")","choices":["공든 탑이 무너지랴","하나부터 열까지 챙겼다","불난 집에 부채질한다","손바닥으로 하늘 가리기다"],"answer":2,"explain":"\"불난 집에 부채질한다\"는 남의 어려움이나 갈등·재앙을 점점 더 커지도록 부추긴다는 뜻입니다."},
  {"subject":"국어","question":"속담 \"가는 말이 고와야 오는 말이 곱다\"가 주는 교훈은?","choices":["내가 먼저 좋게 말해야 한다","항상 목소리를 작게 내야 한다","말을 많이 할수록 친구가 많아진다","글씨를 예쁘게 써야 한다"],"answer":0,"explain":"상대를 존중하며 고운 말을 써야 나도 좋은 말을 들을 수 있다는 속담입니다."},
  {"subject":"국어","question":"속담 \"백지장도 맞들면 낫다\"의 뜻으로 알맞은 것은?","choices":["종이는 혼자 들면 구겨진다","쉬운 일도 힘을 합치면 더 쉽다","힘센 친구에게 일을 맡기는 것이 좋다","그림을 그릴 때는 흰 종이가 필요하다"],"answer":1,"explain":"아무리 가벼운 일이라도 서로 협력하면 더 쉽고 잘 해낼 수 있다는 뜻입니다."},
  {"subject":"국어","question":"속담 \"소 잃고 외양간 고친다\"의 뜻으로 알맞은 것은?","choices":["미리 철저하게 대비해 두면 손해를 막을 수 있다","친구가 어려울 때 먼저 도와야 한다","일이 이미 잘못된 뒤에야 뒤늦게 손을 쓴다","작은 실수라도 바로 사과해야 한다"],"answer":2,"explain":"\"소 잃고 외양간 고친다\"는 이미 일을 그르친 뒤에 뉘우치고 대책을 세워 봐야 소용없음을 뜻합니다."},
  {"subject":"국어","question":"속담 \"등잔 밑이 어둡다\"는 어떤 상황에 쓰기 알맞은가요?","choices":["멀리 있는 목표를 향해 열심히 노력할 때","가까이 있는 것을 잘 알아차리지 못할 때","어두운 밤길을 혼자 걸어갈 때","약속을 지키지 않아 신뢰를 잃었을 때"],"answer":1,"explain":"\"등잔 밑이 어둡다\"는 아주 가까운 곳에 있는 일이나 물건을 오히려 발견하지 못할 때 쓰는 속담입니다."},
  {"subject":"국어","question":"속담 \"우물 안 개구리\"는 어떤 사람을 비유하는 말인가요?","choices":["수영을 아주 잘하는 사람","목소리가 아주 큰 사람","좁은 식견에 갇혀 있는 사람","시원한 곳을 좋아하는 사람"],"answer":2,"explain":"\"우물 안 개구리\"는 자기 주변만 알고 넓은 세상의 형편을 모르는 사람을 뜻합니다."},
  {"subject":"국어","question":"다음 중 \"속담\"과 그 뜻이 통하는 \"사자성어\"가 바르게 연결된 것은?","choices":["가는 말이 고와야 오는 말이 곱다 - 우왕좌왕","백지장도 맞들면 낫다 - 작심삼일","소 잃고 외양간 고친다 - 일석이조","티끌 모아 태산 - 적소성대"],"answer":3,"explain":"작은 것이 모여 큰 것을 이룬다는 \"티끌 모아 태산\"은 작은 것이 쌓여 큰 것을 이룬다는 적소성대(積小成大)와 뜻이 통합니다."},
  {"subject":"국어","question":"빈칸에 들어갈 가장 자연스러운 낱말은? (\"따뜻한 햇빛이 교실 창가에 환하게 ___.\")","choices":["가르친다","비춘다","비친다","맞춘다"],"answer":2,"explain":"빛이 스스로 닿아 드러날 때는 \"비치다(비친다)\"를 씁니다."},
  {"subject":"국어","question":"빈칸에 들어갈 가장 자연스러운 낱말은? (\"어려운 퀴즈의 정답을 단번에 ___.\")","choices":["틀리었다","맞추었다","비추었다","맞히었다"],"answer":3,"explain":"문제에 대한 옳은 답을 대는 것은 \"맞히다\", 두 대상을 비교하거나 조립하는 것은 \"맞추다\"입니다."},
  {"subject":"국어","question":"빈칸에 들어갈 가장 자연스러운 낱말은? (\"내 생각은 친구의 생각과 조금 ___.\")","choices":["다르다","틀리다","맞히다","짧다"],"answer":0,"explain":"서로 같지 않음을 나타낼 때는 \"틀리다\"가 아니라 \"다르다\"를 써야 합니다."},
  {"subject":"국어","question":"빈칸에 들어갈 가장 자연스러운 낱말은? (\"손가락으로 칠판 위 지도를 ___ 설명하였다.\")","choices":["기다리며","가리키며","가르치며","고치며"],"answer":1,"explain":"방향이나 대상을 손가락 등으로 짚어 보일 때는 \"가리키다\"를 씁니다."},
  {"subject":"국어","question":"다음 빈칸에 들어갈 알맞은 낱말은? (\"시골에 계신 할머니께 정성껏 쓴 편지를 ___.\")","choices":["붙였다","부쳤다","붙혔다","부첬다"],"answer":1,"explain":"편지나 물건을 우편 등으로 보낼 때는 \"부치다\"를 쓰므로 \"부쳤다\"가 바릅니다."},
  {"subject":"국어","question":"다음 빈칸에 들어갈 알맞은 낱말은? (\"친구와 정한 약속 시간은 ___ 지켜야 한다.\")","choices":["반드시","반듯이","반듯히","반드히"],"answer":0,"explain":"\"틀림없이, 꼭\"이라는 뜻일 때는 \"반드시\"를, 모양이 비뚤어지지 않고 바르게라는 뜻일 때는 \"반듯이\"를 씁니다."},
  {"subject":"국어","question":"다음 빈칸에 들어갈 올바른 맞춤법 표기는? (\"교실 문을 활짝 열어 환기를 ___.\")","choices":["시키자","식히자","식키자","시치자"],"answer":0,"explain":"어떤 동작을 하게 할 때는 \"시키다\"를 쓰고, 뜨거운 것을 차갑게 할 때는 \"식히다\"를 씁니다."},
  {"subject":"국어","question":"빈칸 (가), (나)에 들어갈 낱말이 바르게 짝지어진 것은? (\"벽에 안내문을 (가) 뒤, 책상을 (나) 정렬했다.\")","choices":["(가) 부친 - (나) 반드시","(가) 붙인 - (나) 반듯이","(가) 붙인 - (나) 반드시","(가) 부친 - (나) 반듯이"],"answer":1,"explain":"벽에 떨어지지 않게 대는 것은 \"붙이다\", 비뚤어지지 않고 바르게 정렬하는 것은 \"반듯이\"가 알맞습니다."},
  {"subject":"국어","question":"빈칸 (가), (나)에 들어갈 낱말이 바르게 짝지어진 것은? (\"국을 식탁에 올려놓고 조금 (가) 뒤에 먹으려다, 그만 국그릇을 (나) 말았다.\")","choices":["(가) 식힌 - (나) 엎고","(가) 시킨 - (나) 업고","(가) 식힌 - (나) 업고","(가) 시킨 - (나) 엎고"],"answer":0,"explain":"뜨거운 것을 차갑게 하는 것은 \"식히다\", 그릇을 뒤집어 쏟는 것은 \"엎다\"가 바른 표기입니다."},
  {"subject":"국어","question":"다음 중 띄어쓰기가 모두 바르게 된 문장은?","choices":["내가 할 수 있는 일부터 차근차근 해 보자.","내가 할수 있는 일부터 차근차근 해보자.","내가 할 수있는 일 부터 차근차근 해 보자.","내가할 수 있는 일부터 차근 차근 해 보자."],"answer":0,"explain":"의존 명사 \"수\"는 앞말과 띄어 \"할 수 있는\"으로 쓰고, 조사 \"부터\"는 앞말에 붙여 씁니다."},
  {"subject":"국어","question":"\"내 마음은 호수요\"처럼 어떤 대상을 다른 대상에 빗대어 \"A는 B다\" 형태로 나타내는 표현 방법은?","choices":["직유법","은유법","과장법","반복법"],"answer":1,"explain":"\"~처럼, ~같이\" 없이 원관념과 보조관념을 직접 연결해 빗대는 표현 방법은 은유법입니다."},
  {"subject":"국어","question":"\"구름이 솜사탕처럼 폭신하다\"처럼 \"~처럼, ~같이\"를 사용해 직접 빗대는 표현 방법은?","choices":["직유법","의인법","대구법","도치법"],"answer":0,"explain":"\"~처럼, ~같이, ~인 듯\" 같은 말을 써서 두 대상을 직접 비교해 빗대는 방법은 직유법입니다."},
  {"subject":"국어","question":"시에서 사람이 아닌 사물이나 자연을 사람처럼 표현하는 비유법은?","choices":["직유법","의인법","반복법","대구법"],"answer":1,"explain":"사람이 아닌 대상을 사람처럼 생각하고 행동하게 나타내는 표현을 의인법이라고 합니다."},
  {"subject":"국어","question":"연극 대본(희곡)에서 인물의 행동·표정이나 무대 배경을 괄호 안에 설명해 놓은 부분은?","choices":["대사","해설","지문","표제"],"answer":2,"explain":"연극 대본에서 인물의 움직임, 표정, 말투, 조명·음향 등을 지시하는 글을 지문이라고 합니다."},
  {"subject":"국어","question":"이야기에서 시간 순서대로 진행되다가 과거의 기억을 떠올리는 \"회상 장면\"을 넣었을 때의 효과는?","choices":["글의 분량만 늘어나 읽기가 불편해진다.","인물의 이름을 숨길 수 있다.","인물이 행동한 까닭을 이해할 수 있다.","이야기의 배경이 반드시 미래로 바뀐다."],"answer":2,"explain":"과거 회상 장면을 활용하면 인물이 현재 보이는 말과 행동의 배경 및 심리를 설득력 있게 보여 줄 수 있습니다."},
  {"subject":"국어","question":"논설문의 알맞은 3단 구성은 무엇인가요?","choices":["기 - 승 - 전 - 결","표제 - 부제 - 전문","발단 - 전개 - 결말","서론 - 본론 - 결론"],"answer":3,"explain":"주장과 근거로 독자를 설득하는 논설문은 서론-본론-결론으로 구성합니다."},
  {"subject":"국어","question":"논설문에서 글쓴이의 주장을 뒷받침하기 위해 반드시 필요한 것은?","choices":["알맞고 타당한 근거","아주 길고 어려운 낱말","재미있는 만화 그림","인물들의 대화문"],"answer":0,"explain":"논설문은 주장이 옳음을 설득하기 위해 알맞고 믿을 만한 근거를 제시해야 합니다."},
  {"subject":"국어","question":"신문 기사문에서 기사 전체의 내용을 한눈에 알 수 있게 크게 뽑은 제목을 무엇이라고 하나요?","choices":["본문","전문(리드)","표제","해설"],"answer":2,"explain":"표제는 기사에서 가장 핵심적인 내용을 짧고 인상 깊게 나타낸 큰 제목입니다."},
  {"subject":"국어","question":"기사문을 쓸 때 사실이 정확하게 전달되도록 반드시 고려해야 하는 6가지 요소는?","choices":["오감 표현","삼권 분립","기승전결","육하원칙"],"answer":3,"explain":"기사문은 육하원칙에 따라 객관적이고 정확하게 사실을 전달해야 합니다."},
  {"subject":"국어","question":"토의와 토론의 차이점으로 바르게 설명한 것은?","choices":["토의는 항상 찬성과 반대로 편을 나눈다","토론은 문제 해결을 위해 모두가 같은 의견만 말한다","토의는 해결 방안 찾기, 토론은 찬반 주장하기이다","토의와 토론은 완전히 같은 말이다"],"answer":2,"explain":"토의는 공동의 문제를 해결할 최선의 방법을 함께 모색하고, 토론은 찬성과 반대로 나뉘어 논리적으로 설득합니다."},
  {"subject":"국어","question":"토론에서 상대편의 주장이 가진 허점을 근거를 들어 반박하는 단계는 무엇인가요?","choices":["주제 정하기","반론","입론","배심원 판정"],"answer":1,"explain":"입론은 자기 주장을 처음 펼치는 단계이고, 상대 주장의 문제점을 따져 묻고 반박하는 단계가 \"반론\"입니다."},
  {"subject":"국어","question":"다음 기사문 문장에서 육하원칙 중 빠져 있는 요소는? (\"지난 10일 오전, 6학년 2반 학생들은 교실에서 환경 보호 캠페인을 펼쳤다.\")","choices":["누가","언제","어디서","왜"],"answer":3,"explain":"언제(지난 10일 오전), 누가(6학년 2반 학생들), 어디서(교실), 무엇을(환경 보호 캠페인)은 있으나 \"왜\" 펼쳤는지는 빠져 있습니다."},
  {"subject":"국어","question":"같은 사건을 다룬 두 신문의 제목과 사진이 서로 다를 때, 독자가 가져야 할 올바른 읽기 태도는?","choices":["제목이 더 자극적인 기사만 무조건 믿는다.","여러 자료를 비교하며 비판적으로 읽는다.","사진만 보고 본문 내용은 읽지 않아도 된다.","두 신문 모두 사실이 아니므로 아예 읽지 않는다."],"answer":1,"explain":"매체 자료는 글쓴이나 언론사의 관점에 따라 같은 사실도 다르게 구성될 수 있으므로 여러 자료를 비교하며 읽어야 합니다."},
  {"subject":"국어","question":"빈칸에 들어갈 가장 자연스러운 이어 주는 말은? (\"나는 일찍 출발했다. ___ 차가 막혀 지각했다.\")","choices":["그리고","따라서","그래서","하지만"],"answer":3,"explain":"앞 내용과 반대되거나 예상과 다른 결과가 이어질 때는 \"하지만\"을 씁니다."},
  {"subject":"국어","question":"두 대상의 공통점과 차이점을 중심으로 내용을 정리하여 설명하는 글의 전개 방법은?","choices":["시간 순서","문제와 해결","공간 이동","비교와 대조"],"answer":3,"explain":"공통점을 밝히는 것을 비교, 차이점을 밝히는 것을 대조라고 하며 두 대상을 또렷이 설명할 때 쓰입니다."},
  {"subject":"국어","question":"다음 문장이 자연스럽게 호응되도록 빈칸에 들어갈 말로 알맞은 것은? (\"아무리 바쁘더라도 아침밥은 꼭 ___.\")","choices":["거르는 편이다","안 먹었으면 좋겠다","챙겨 먹어야 한다","먹었을지도 모른다"],"answer":2,"explain":"\"아무리 ~더라도\"와 \"꼭\"은 뒤에 당위나 강한 의지(\"~어야 한다\")와 자연스럽게 호응합니다."},
  {"subject":"국어","question":"다음 문장을 자연스러운 우리말 표현으로 바르게 고친 것은? (\"이 노래는 많은 학생들에 의해 불려지고 있다.\")","choices":["이 노래는 많은 학생들에게 불리고 있다.","이 노래는 많은 학생들에 의해 불려져지고 있다.","이 노래는 많은 학생들이 불려졌다.","이 노래는 많은 학생들에게 불리워지고 있다."],"answer":0,"explain":"\"불려지고\"는 이중 피동 표현이므로 \"불리고 있다\"로 고쳐 쓰는 것이 바릅니다."},
  // 사회 (45문항)
  {"subject":"사회","question":"1960년 3·15 부정 선거에 항거하여 학생과 시민들이 일으킨 민주화 운동은?","choices":["4·19 혁명","6월 민주 항쟁","5·18 민주화 운동","3·1 운동"],"answer":0,"explain":"4·19 혁명은 부정 선거를 규탄하며 민주주의를 지켜 낸 역사적 사건입니다."},
  {"subject":"사회","question":"1980년 광주에서 계엄군의 무력 진압에 맞서 민주주의를 지키려 한 사건은?","choices":["동학 농민 운동","5·18 민주화 운동","4·19 혁명","6월 민주 항쟁"],"answer":1,"explain":"5·18 민주화 운동은 광주 시민들이 군사 독재에 맞서 민주화를 요구한 운동입니다."},
  {"subject":"사회","question":"1987년 대통령 직선제 개헌을 이끌어 낸 전국적인 민주화 운동은?","choices":["5·18 민주화 운동","갑신정변","6월 민주 항쟁","4·19 혁명"],"answer":2,"explain":"6월 민주 항쟁의 결과로 국민이 직접 대통령을 뽑는 대통령 직선제가 이루어졌습니다."},
  {"subject":"사회","question":"우리나라에서 법을 만들고 개정하며 국가 예산을 심의·확정하는 기관은?","choices":["법원","행정부","헌법재판소","국회"],"answer":3,"explain":"국회는 국민이 뽑은 국회의원으로 구성되어 법률을 제정하는 입법부입니다."},
  {"subject":"사회","question":"대통령과 국무총리, 여러 부처가 속해 국회가 만든 법에 따라 나라 살림을 실행하는 곳은?","choices":["행정부","사법부","국회","지방 의회"],"answer":0,"explain":"행정부는 법을 집행하고 국민을 위한 다양한 정책을 펼칩니다."},
  {"subject":"사회","question":"법을 어긴 사람이나 사람들 사이의 다툼을 법에 따라 공정하게 재판하는 기관은?","choices":["국회","법원(사법부)","행정부","선거관리위원회"],"answer":1,"explain":"법원은 법을 해석하고 적용해 공정한 판결을 내리는 사법부입니다."},
  {"subject":"사회","question":"국가 권력을 입법부·행정부·사법부로 나누어 서로 견제하고 균형을 이루는 원리는?","choices":["다수결의 원칙","시장 경제","삼권 분립","지방 자치"],"answer":2,"explain":"삼권 분립은 권력이 한 곳에 집중되어 국민 자유를 해치는 것을 막기 위한 원리입니다."},
  {"subject":"사회","question":"지역 주민이 직접 대표를 뽑아 지역의 일을 스스로 해결하는 제도는?","choices":["삼권 분립","의원 내각제","중앙 집권 제도","지방 자치 제도"],"answer":3,"explain":"지방 자치 제도는 지역 실정에 맞는 일을 주민과 지역 대표가 스스로 결정하는 제도입니다."},
  {"subject":"사회","question":"우리나라의 최고 법으로, 국민의 기본권과 국가 기관의 운영 원리가 담겨 있는 법은?","choices":["조례","규칙","헌법","협약"],"answer":2,"explain":"헌법은 한 나라의 가장 기본이 되는 최고 법으로, 다른 모든 법은 헌법에 어긋나면 안 됩니다."},
  {"subject":"사회","question":"삼권 분립에서 \"국회가 행정부를 견제\"하는 권한으로 가장 알맞은 것은?","choices":["법률안 거부권 행사","위헌 법률 심판 제청","국정감사와 예산안 심의","대법관 임명권"],"answer":2,"explain":"국회는 국정감사와 예산안 심의를 통해 행정부의 정책 집행을 감시하고 견제합니다."},
  {"subject":"사회","question":"어떤 사람이 거동이 불편한 가족 대신 투표소에 가서 가족 몫까지 투표했다면, 이는 어떤 선거 원칙에 어긋나나요?","choices":["보통 선거","비밀 선거","평등 선거","직접 선거"],"answer":3,"explain":"직접 선거는 다른 사람이 대신 투표하지 않고 유권자 본인이 직접 투표해야 하는 원칙입니다."},
  {"subject":"사회","question":"삼권 분립에서 대통령(행정부)이 국회를 견제하기 위해 국회가 의결한 법률안에 이의가 있을 때 다시 논의해 달라고 돌려보내는 권한은?","choices":["법률안 거부권","국정감사권","위헌 법률 심판 제청권","탄핵 소추권"],"answer":0,"explain":"대통령은 국회가 통과시킨 법률안에 문제가 있다고 판단하면 재의를 요구(법률안 거부권)하여 입법부를 견제합니다."},
  {"subject":"사회","question":"경제 활동에서 일자리를 제공하고 물건이나 서비스를 만들어 파는 경제 주체는?","choices":["기업","국회","가계","법원"],"answer":0,"explain":"기업은 생산 활동을 통해 이윤을 추구하며 가계에 일자리와 소득을 제공합니다."},
  {"subject":"사회","question":"경제 활동에서 기업에 일손을 제공하고 얻은 소득으로 필요한 물건을 소비하는 주체는?","choices":["정부","가계","기업","은행"],"answer":1,"explain":"가계는 소비 생활의 주체이자 기업에 노동력을 제공하는 생산 요소 공급자입니다."},
  {"subject":"사회","question":"한정된 돈으로 여러 가지 중 하나를 고를 때, 가장 적은 비용으로 가장 큰 만족을 얻으려는 선택은?","choices":["충동 소비","독점 거래","합리적 선택","과소비"],"answer":2,"explain":"합리적 선택은 가격·품질·필요성을 꼼꼼히 따져 가장 알맞은 것을 고르는 것입니다."},
  {"subject":"사회","question":"1960년대 우리나라 경제 성장의 중심이었던 가발·신발·섬유 같은 산업은?","choices":["경공업","중화학 공업","인공지능 산업","우주 항공 산업"],"answer":0,"explain":"1960년대에는 풍부한 노동력을 바탕으로 섬유·신발 등 경공업 중심의 성장을 이루었습니다."},
  {"subject":"사회","question":"1970년대 이후 우리나라가 집중 육성한 철강·조선·석유 화학·자동차 같은 산업은?","choices":["경공업","중화학 공업","농업","수산업"],"answer":1,"explain":"1970년대에는 철강, 조선, 석유 화학, 기계 등 중화학 공업을 중심으로 크게 발전했습니다."},
  {"subject":"사회","question":"개발도상국 생산자에게 정당한 대가를 지불해 가난을 줄이려는 착한 무역 운동은?","choices":["공정 무역","보호 무역","밀수 무역","독점 무역"],"answer":0,"explain":"공정 무역은 정당한 가격을 보장하여 생산자의 자립과 지속 가능한 발전을 돕습니다."},
  {"subject":"사회","question":"시장에서 딸기의 생산량(공급)은 그대로인데, 건강에 좋다는 뉴스가 나와 사려는 사람(수요)이 급증하면 가격은 어떻게 될까요?","choices":["가격이 오른다","가격이 내린다","항상 무료가 된다","가격이 변하지 않는다"],"answer":0,"explain":"공급보다 수요가 많아지면 사려는 사람 사이에 경쟁이 생겨 시장 가격이 오릅니다."},
  {"subject":"사회","question":"민수가 5,000원으로 \"영화 보기\"와 \"책 사기\" 중 고민하다가 책을 샀다면, 이때 포기한 \"영화 보기\"의 가치를 무엇이라고 하나요?","choices":["조례","세금","원주율","기회비용"],"answer":3,"explain":"하나를 선택함으로써 포기해야 하는 다른 대안의 가치를 \"기회비용\"이라고 합니다."},
  {"subject":"사회","question":"시장에서 어떤 인기 장난감을 사려는 사람(수요)은 그대로인데, 여러 공장이 새로 생겨 생산량(공급)이 크게 늘어나면 가격은 어떻게 변할까요?","choices":["물건이 부족해져 가격이 오른다.","생산량이 늘었으므로 가격이 두 배로 뛴다.","공급이 수요보다 많아져 가격이 내려간다.","시장이 사라진다."],"answer":2,"explain":"수요가 일정할 때 공급이 늘어나면 판매자 간 경쟁이 커져 물건 가격이 내려갑니다."},
  {"subject":"사회","question":"환율(1달러당 원화 가격)이 1,200원에서 1,500원으로 크게 올랐을 때, 다음 중 상대적으로 부담이 커지는 경우는?","choices":["외국에 자동차를 팔아 달러를 벌어들이는 국내 수출 기업","미국 여행을 가려고 달러를 사야 하는 사람","외국인 관광객이 한국에서 원화로 환전해 쇼핑할 때","국내에서 생산한 쌀을 국내 시장에서 살 때"],"answer":1,"explain":"환율이 오르면 같은 1달러를 사기 위해 더 많은 원화를 내야 하므로 해외여행객과 수입 기업의 부담이 커집니다."},
  {"subject":"사회","question":"적도를 기준으로 북쪽과 남쪽으로 얼마나 떨어져 있는지 나타내는 가로선은?","choices":["위선(위도)","경선(경도)","자오선","등고선"],"answer":0,"explain":"위도는 적도(0°)를 기준으로 북위와 남위로 나누어 기후대 파악에 도움을 줍니다."},
  {"subject":"사회","question":"일 년 내내 덥고 비가 자주 내려 지붕이 뾰족하고 바닥을 띄운 고상 가옥이 발달한 기후는?","choices":["한대 기후","열대 기후","건조 기후","냉대 기후"],"answer":1,"explain":"열대 기후 지역은 비가 잘 흘러내리게 지붕을 뾰족하게 만들고 바람이 잘 통하게 집을 짓습니다."},
  {"subject":"사회","question":"비가 거의 내리지 않아 낮과 밤의 기온 차가 크고, 흙벽돌집이나 이동식 천막집이 발달한 기후는?","choices":["열대 기후","한대 기후","건조 기후","온대 기후"],"answer":2,"explain":"사막과 초원이 나타나는 건조 기후에서는 햇볕을 막는 두꺼운 흙벽돌집이나 유목 천막(게르 등)이 발달했습니다."},
  {"subject":"사회","question":"지구촌의 평화 유지와 국제 협력을 위해 1945년에 설립된 대표적인 국제기구는?","choices":["국회","대한체육회","유엔(UN)","공정거래위원회"],"answer":2,"explain":"유엔(UN, 국제 연합)은 세계 평화와 인권, 빈곤 해결을 위해 활동하는 국제기구입니다."},
  {"subject":"사회","question":"미래 세대가 사용할 자원을 해치지 않으면서 현재의 필요를 채우는 발전 방식은?","choices":["무분별한 개발","지속 가능한 발전","자원 독점","일회용 소비"],"answer":1,"explain":"지속 가능한 발전은 환경 보호·경제 성장·사회적 평등이 조화를 이루는 발전입니다."},
  {"subject":"사회","question":"세계의 5대양 중 가장 넓으며 아시아·오세아니아와 아메리카 대륙 사이에 펼쳐진 바다는?","choices":["대서양","인도양","북극해","태평양"],"answer":3,"explain":"태평양은 지구 표면의 약 3분의 1을 차지하는 세계에서 가장 넓은 대양입니다."},
  {"subject":"사회","question":"정부 기관이 아니라 세계 시민들이 자발적으로 모여 기아, 환경, 인권 같은 지구촌 문제를 해결하는 단체는?","choices":["국회","지방 의회","대법원","비정부 기구"],"answer":3,"explain":"국경없는의사회, 그린피스 등 정부의 지시를 받지 않고 지구촌 문제를 돕는 단체를 비정부 기구(NGO)라고 합니다."},
  {"subject":"사회","question":"전 세계의 문화유산과 자연유산을 보호하고 교육·과학·문화 협력을 이끄는 유엔 산하 기구는?","choices":["세계보건기구(WHO)","유니세프(UNICEF)","세계무역기구(WTO)","유네스코(UNESCO)"],"answer":3,"explain":"유네스코(UNESCO)는 세계유산 지정과 보호, 교육·문화 교류를 담당합니다."},
  {"subject":"사회","question":"한 나라의 주권이 미치는 범위인 \"영역\"을 이루는 세 가지 요소로 바르게 짝지어진 것은?","choices":["영토, 영해, 영공","산지, 하천, 평야","입법, 행정, 사법","수출, 수입, 무역"],"answer":0,"explain":"우리나라의 영역은 땅(영토), 바다(영해), 하늘(영공)으로 이루어집니다."},
  {"subject":"사회","question":"우리나라가 추운 1월 겨울일 때, 남반구에 위치한 오스트레일리아(호주) 시드니의 계절과 생활 모습으로 알맞은 것은?","choices":["우리나라와 똑같이 눈이 내리는 한겨울이다","단풍이 드는 서늘한 가을이다","더운 여름이므로 반소매 옷을 입고 해수욕을 즐긴다","일 년 내내 얼음으로 덮여 있어 썰매를 탄다"],"answer":2,"explain":"북반구와 남반구는 계절이 반대이므로 우리나라의 1월 겨울은 남반구 오스트레일리아의 한여름입니다."},
  {"subject":"사회","question":"한옥의 구조 중 여름의 더위를 피하기 위해 만든 공간과 겨울의 추위를 이기기 위해 만든 난방 시설의 짝으로 옳은 것은?","choices":["여름: 온돌 / 겨울: 대청마루","여름: 아궁이 / 겨울: 초가지붕","여름: 대청마루 / 겨울: 온돌","여름: 굴뚝 / 겨울: 처마"],"answer":2,"explain":"조상들은 사계절 기후에 맞추어 여름용 대청마루와 겨울용 온돌을 한 집 안에 조화롭게 설계했습니다."},
  {"subject":"사회","question":"기원전 2333년 단군왕검이 세웠다고 전해지는 우리나라 최초의 국가는?","choices":["고구려","고조선","부여","신라"],"answer":1,"explain":"고조선은 청동기 문화를 바탕으로 단군왕검이 건국한 우리나라 최초의 국가입니다."},
  {"subject":"사회","question":"고구려의 전성기를 이끌며 만주와 요동 지방으로 영토를 크게 넓힌 왕은?","choices":["근초고왕","진흥왕","성왕","광개토 대왕"],"answer":3,"explain":"광개토 대왕은 활발한 정복 활동으로 고구려 영토를 크게 확장했습니다."},
  {"subject":"사회","question":"고구려가 멸망한 뒤 대조영이 고구려 유민과 말갈족을 이끌고 세운 나라는?","choices":["후백제","발해","고려","가야"],"answer":1,"explain":"698년 대조영이 만주 동모산에서 발해를 세워 \"해동성국\"으로 불릴 만큼 번성했습니다."},
  {"subject":"사회","question":"고려 시대에 몽골의 침략을 부처의 힘으로 물리치려는 염원을 담아 만든 목판 문화유산은?","choices":["직지심체요절","훈민정음","동의보감","팔만대장경"],"answer":3,"explain":"합천 해인사에 보관된 팔만대장경은 세계기록유산으로 등재된 고려의 목판 경전입니다."},
  {"subject":"사회","question":"1377년 고려 청주 흥덕사에서 인쇄되어 유네스코 세계기록유산에 오른 세계에서 가장 오래된 금속 활자본은?","choices":["직지심체요절","삼국사기","삼국유사","경국대전"],"answer":0,"explain":"직지심체요절은 독일 구텐베르크의 금속 활자보다 약 70여 년 앞서 인쇄되었습니다."},
  {"subject":"사회","question":"고려 거란의 1차 침입 당시, 장군 \"서희\"가 싸우지 않고 외교 담판으로 거란군을 물러나게 하고 얻어 낸 땅은?","choices":["제주도","강동 6주","독도","울릉도"],"answer":1,"explain":"서희는 거란 장수 소손녕과의 뛰어난 외교 담판을 통해 압록강 동쪽의 강동 6주를 확보했습니다."},
  {"subject":"사회","question":"고려청자의 독특한 제작 기법으로, 그릇 표면에 무늬를 파낸 뒤 흰 흙이나 검은 흙을 채워 넣고 유약을 발라 구운 기법은?","choices":["목판 인쇄술","활판 인쇄술","석굴 조각술","상감 기법"],"answer":3,"explain":"상감 청자는 고려 장인들이 발전시킨 독창적인 도자기 공예 기술입니다."},
  {"subject":"사회","question":"조선 세종 때 백성들이 쉽게 글자를 읽고 쓸 수 있도록 창제한 우리 문자는?","choices":["이두","한자","훈민정음","향찰"],"answer":2,"explain":"세종 대왕은 1443년 훈민정음을 창제하고 1446년 반포하였습니다."},
  {"subject":"사회","question":"1592년 임진왜란 때 거북선과 학익진 전술로 한산도 대첩을 승리로 이끈 장군은?","choices":["이순신","강감찬","을지문덕","권율"],"answer":0,"explain":"이순신 장군은 한산도 대첩과 명량 대첩 등에서 조선 수군을 이끌어 나라를 지켰습니다."},
  {"subject":"사회","question":"정약용이 수원 화성을 쌓을 때 고안하여 무거운 돌을 적은 힘으로 들어 올려 공사 기간과 비용을 크게 줄인 기구는?","choices":["측우기","앙부일구","거중기","혼천의"],"answer":2,"explain":"거중기는 도르래의 원리를 이용해 적은 힘으로도 무거운 돌을 들어 올릴 수 있게 만든 장치입니다."},
  {"subject":"사회","question":"조선 시대 김정호가 전국을 답사하고 기존 지도를 집대성해 만든 정밀한 우리나라 목판 지도는?","choices":["대동여지도","혼일강리역대국도지도","세계 전도","천상열차분야지도"],"answer":0,"explain":"대동여지도는 10리마다 눈금을 표시하고 산줄기·하천·도로를 정밀하게 담아낸 조선 후기 최고의 지도입니다."},
  {"subject":"사회","question":"1948년 8월 15일에 수립되어 오늘날까지 이어지고 있는 우리나라 정부의 이름은?","choices":["대한 제국","고려 정부","대한민국 정부","조선 총독부"],"answer":2,"explain":"1948년 5·10 총선거와 제헌 헌법 제정을 거쳐 8월 15일 대한민국 정부가 수립되었습니다."},
  // 영어 (40문항)
  {"subject":"영어","question":"\"Where is the library?\"에 가장 알맞은 대답은?","choices":["It is next to the bank.","Yes, I am.","At three o’clock.","I like reading books."],"answer":0,"explain":"장소(Where)를 묻는 질문에는 위치를 알려 주는 대답이 알맞습니다."},
  {"subject":"영어","question":"\"What time do you get up?\"에 가장 알맞은 대답은?","choices":["By bus.","At seven.","In the park.","It’s sunny."],"answer":1,"explain":"시각(What time)을 묻는 질문에는 시간(At seven.)으로 답합니다."},
  {"subject":"영어","question":"\"How do you get to school?\"에 가장 알맞은 대답은?","choices":["Science.","I’m twelve.","On foot.","Yesterday."],"answer":2,"explain":"학교에 가는 방법(How)을 물었으므로 \"On foot.(걸어서)\"이 알맞습니다."},
  {"subject":"영어","question":"\"Can you help me?\"에 흔히 쓰는 긍정 대답은?","choices":["Nice to meet you.","See you tomorrow.","No, thanks.","Sure, I can."],"answer":3,"explain":"도움을 요청할 때 흔히 \"Sure, I can.\"으로 기꺼이 수락합니다."},
  {"subject":"영어","question":"\"What grade are you in?\"에 초등 6학년 학생의 알맞은 대답은?","choices":["I’m in the sixth grade.","It’s Monday.","I’m twelve years old.","I’m from Korea."],"answer":0,"explain":"학년(grade)을 묻는 질문이므로 \"sixth grade(6학년)\"로 답합니다."},
  {"subject":"영어","question":"\"What’s wrong?\"에 몸이 아픈 친구의 알맞은 대답은?","choices":["Turn left.","I have a cold.","It’s ten dollars.","I’m fine, thank you."],"answer":1,"explain":"무슨 일이 있는지(아픈지) 묻는 말에 \"I have a cold.(감기에 걸렸어.)\"가 알맞습니다."},
  {"subject":"영어","question":"\"How much is this cap?\"에 가장 알맞은 대답은?","choices":["It’s blue.","I have two caps.","It’s 10 dollars.","It’s on the desk."],"answer":2,"explain":"가격(How much)을 묻는 질문에는 금액으로 답해야 합니다."},
  {"subject":"영어","question":"\"What are you going to do this weekend?\"에 알맞은 대답은?","choices":["I went to the zoo yesterday.","It’s sunny today.","I like pizza.","I’m going to visit my uncle."],"answer":3,"explain":"미래 계획(be going to)을 물었으므로 \"I’m going to ~\"로 답합니다."},
  {"subject":"영어","question":"\"What did you do yesterday?\"에 알맞은 대답은?","choices":["I played soccer.","I will play soccer.","I like soccer.","I am playing soccer."],"answer":0,"explain":"어제 한 일(과거)을 물었으므로 과거형 동사 \"played\"를 씁니다."},
  {"subject":"영어","question":"\"When is your birthday?\"에 알맞은 대답은?","choices":["I’m happy.","It’s May 5th.","At the park.","It’s in Seoul."],"answer":1,"explain":"날짜(When)를 묻는 질문에는 월과 일(May 5th)로 답합니다."},
  {"subject":"영어","question":"\"How often do you brush your teeth?\"에 알맞은 대답은?","choices":["Three times a day.","Yes, I do.","In the bathroom.","With a toothbrush."],"answer":0,"explain":"빈도(How often)를 묻는 질문에는 횟수(Three times a day.)로 답합니다."},
  {"subject":"영어","question":"\"Whose umbrella is this?\"에 알맞은 대답은?","choices":["It’s Minho’s.","Go straight.","It’s five dollars.","It’s raining."],"answer":0,"explain":"누구의 물건인지(Whose) 물었으므로 소유격 \"It’s Minho’s.\"가 알맞습니다."},
  {"subject":"영어","question":"\"What do you want to be in the future?\"에 알맞은 대답은?","choices":["Yes, please.","It’s hot today.","I want to be a cook.","I went to Busan."],"answer":2,"explain":"장래 희망을 묻는 질문이므로 \"I want to be a cook.\"가 알맞습니다."},
  {"subject":"영어","question":"\"How was your vacation?\"에 알맞은 대답은?","choices":["Here you are.","It was great!","I’m going to swim.","It’s on the second floor."],"answer":1,"explain":"방학이 어땠는지 과거형(was)으로 물었으므로 \"It was great!\"가 자연스럽습니다."},
  {"subject":"영어","question":"\"What does she look like?\"에 가장 알맞은 대답은?","choices":["She likes apples.","She has long curly hair.","She is a doctor.","She is reading a book."],"answer":1,"explain":"\"What does she look like?\"는 외모를 묻는 표현입니다."},
  {"subject":"영어","question":"\"May I take your order?\"라고 점원이 물었을 때 손님의 자연스러운 대답은?","choices":["Here is my homework, Mr. Kim.","Turn right here.","I’m from Busan.","Yes, I’d like a pizza, please."],"answer":3,"explain":"식당에서 주문을 받을 때 \"I’d like ~, please.\"로 원하는 메뉴를 주문합니다."},
  {"subject":"영어","question":"\"May I borrow your pencil?\"의 우리말 뜻으로 알맞은 것은?","choices":["이 연필은 얼마니?","연필 몇 자루 가지고 있니?","네 연필 좀 빌려도 될까?","내 연필 어디 있니?"],"answer":2,"explain":"\"May I ~?\"는 정중하게 허락을 구할 때 쓰는 표현입니다."},
  {"subject":"영어","question":"\"Why don’t we play badminton?\"의 뜻으로 알맞은 것은?","choices":["배드민턴을 왜 안 치니?","너는 배드민턴을 좋아하니?","배드민턴 라켓이 어디 있니?","우리 배드민턴 치는 게 어때?"],"answer":3,"explain":"\"Why don’t we ~?\"는 상대에게 함께 하자고 제안하는 표현입니다."},
  {"subject":"영어","question":"길 안내 표현 \"Go straight two blocks and turn right.\"의 뜻은?","choices":["한 블록 뒤로 돌아가세요.","두 블록 직진해서 오른쪽으로 도세요.","길 건너편에 있습니다.","두 블록 직진해서 왼쪽으로 도세요."],"answer":1,"explain":"\"Go straight\"는 직진, \"turn right\"는 오른쪽으로 돌라는 뜻입니다."},
  {"subject":"영어","question":"치통이 있는 친구에게 해 줄 수 있는 가장 알맞은 조언은?","choices":["You should run fast.","You should go to the dentist.","You should play outside.","You should eat more candy."],"answer":1,"explain":"치통(toothache)에는 치과 의사(dentist)에게 가 보라고 조언하는 것이 알맞습니다."},
  {"subject":"영어","question":"다음 중 영어 단어와 우리말 뜻이 바르게 연결된 것은?","choices":["museum - 병원","library - 은행","bakery - 우체국","bookstore - 서점"],"answer":3,"explain":"museum은 박물관, bakery는 빵집, library는 도서관, bookstore는 서점입니다."},
  {"subject":"영어","question":"가게에서 점원이 \"Can I help you?\"라고 물었을 때 손님의 자연스러운 대답은?","choices":["I’m looking for a T-shirt.","I have a fever.","I’m in the 6th grade.","Turn left at the corner."],"answer":0,"explain":"물건을 찾을 때는 \"I’m looking for ~(~을 찾고 있어요).\"라고 말합니다."},
  {"subject":"영어","question":"\"How do you spell your name?\"의 우리말 뜻으로 알맞은 것은?","choices":["네 이름은 무슨 뜻이니?","너는 몇 살이니?","네 이름 철자를 어떻게 쓰니?","네 별명이 무엇이니?"],"answer":2,"explain":"\"spell\"은 철자를 쓰다/말하다라는 뜻입니다."},
  {"subject":"영어","question":"\"Which season do you like better, summer or winter?\"에 알맞은 대답은?","choices":["Yes, I do.","I like winter better.","It’s sunny today.","In December."],"answer":1,"explain":"둘 중 어느 것을 더 좋아하는지 물었으므로 \"I like ~ better.\"로 답합니다."},
  {"subject":"영어","question":"다음 중 장소 영어 단어와 우리말 뜻이 바르게 연결된 것은?","choices":["hospital - 도서관","museum - 우체국","fire station - 소방서","bakery - 경찰서"],"answer":2,"explain":"fire station은 소방서입니다. (hospital 병원, museum 박물관, bakery 빵집)"},
  {"subject":"영어","question":"표지판에 \"Do not run in the hallway.\"라고 적혀 있을 때, 학생이 지켜야 할 규칙은?","choices":["복도에서 크게 노래해야 한다.","도서관에서 책을 빌려야 한다.","운동장에서만 걸어야 한다.","복도에서 뛰지 말아야 한다."],"answer":3,"explain":"\"Do not run in the hallway.\"는 복도에서 뛰지 말라는 금지 명령문입니다."},
  {"subject":"영어","question":"다음 표지판 안내문 \"Please save water and turn off the lights.\"가 전하는 실천 내용으로 알맞은 것은?","choices":["물을 틀어 놓고 불을 켜 둔다.","교실에서 큰 소리로 말한다.","쓰레기를 아무 곳에나 버린다.","물을 아껴 쓰고 불을 끈다."],"answer":3,"explain":"\"save water\"는 물을 아끼다, \"turn off the lights\"는 불을 끄다라는 뜻입니다."},
  {"subject":"영어","question":"빈칸에 알맞은 위치 전치사는? (\"The park is ___ the bank and the school.\")","choices":["on","at","between","under"],"answer":2,"explain":"\"between A and B\"는 \"A와 B 사이에\"라는 뜻입니다."},
  {"subject":"영어","question":"빈칸에 알맞은 단어는? (\"An elephant is ___ than a mouse.\")","choices":["smaller","shorter","younger","bigger"],"answer":3,"explain":"코끼리가 쥐보다 크므로 \"bigger(더 큰)\"가 알맞습니다."},
  {"subject":"영어","question":"동사 \"go\"의 과거형으로 알맞은 것은?","choices":["went","goed","goes","going"],"answer":0,"explain":"go는 불규칙 동사로 과거형은 \"went\"입니다."},
  {"subject":"영어","question":"동사 \"see\"의 과거형으로 알맞은 것은?","choices":["seed","saw","seen","seeing"],"answer":1,"explain":"see의 과거형은 \"saw(보았다)\"입니다."},
  {"subject":"영어","question":"빈칸에 알맞은 단어는? (\"Please ___ quiet in the library.\")","choices":["was","be","are","is"],"answer":1,"explain":"명령문(Please ~) 뒤에는 동사원형이 오므로 \"Please be quiet\"가 맞습니다."},
  {"subject":"영어","question":"빈칸에 알맞은 단어는? (\"You ___ wear a helmet when you ride a bike.\")","choices":["should","does","are","am"],"answer":0,"explain":"조언이나 의무를 나타낼 때 조동사 \"should(~해야 한다)\"를 씁니다."},
  {"subject":"영어","question":"빈칸에 알맞은 서수(순서) 표현은? (\"My classroom is on the ___ floor.\" - 3층)","choices":["three","threet","third","thirty"],"answer":2,"explain":"층수를 말할 때는 서수를 쓰며, 3번째는 \"third\"입니다."},
  {"subject":"영어","question":"다음 중 비교급 표현이 문법적으로 가장 바르게 쓰인 문장은?","choices":["Today is gooder than yesterday.","My dog is fast than yours.","She is more tall than me.","This bag is heavier than that one."],"answer":3,"explain":"heavy는 y를 i로 고치고 -er을 붙여 heavier가 됩니다. (taller / faster / better)"},
  {"subject":"영어","question":"다음 중 어제 일기를 쓴 문장으로 문법이 올바른 것은?","choices":["Yesterday I went to the park and ate ice cream.","Yesterday I am going to the park.","Yesterday I go to the park and eat ice cream.","Yesterday I will went to the park."],"answer":0,"explain":"Yesterday(어제)는 과거 시제이므로 go→went, eat→ate로 써야 정확합니다."},
  {"subject":"영어","question":"빈칸에 들어갈 가장 자연스러운 말은? (\"A: Why don’t we go to the movies? / B: Sorry, I can’t. ___\")","choices":["That sounds great! Let’s go.","I have to finish my homework.","It’s next to the bank.","I’m twelve years old."],"answer":1,"explain":"제안을 거절(\"Sorry, I can’t.\")한 뒤에는 거절하는 이유(\"숙제를 끝내야 해.\")를 덧붙이는 것이 자연스럽습니다."},
  {"subject":"영어","question":"다음 두 문장의 뜻이 서로 같아지도록 빈칸에 알맞은 말은? (\"Tom is taller than Jerry.\" = \"Jerry is ___ than Tom.\")","choices":["older","taller","shorter","faster"],"answer":2,"explain":"탐이 제리보다 키가 크므로, 제리는 탐보다 키가 작다(shorter)와 같은 뜻입니다."},
  {"subject":"영어","question":"다음 중 문법적으로 가장 바르게 쓴 문장은?","choices":["She go to the museum yesterday.","He don’t like spicy food.","They are going to played soccer.","We visited our uncle last week."],"answer":3,"explain":"last week(지난주)는 과거이므로 과거형 visited를 쓴 문장이 올바릅니다."},
  {"subject":"영어","question":"다음 대화의 빈칸에 들어갈 가장 자연스러운 말은? (\"A: Can I try on these shoes? / B: Sure. ___ / A: Size 240, please.\")","choices":["How much are they?","Where do you live?","What size do you want?","What color is your bag?"],"answer":2,"explain":"손님이 \"Size 240, please.\"라고 답했으므로 점원은 원하는 치수를 묻는 \"What size do you want?\"를 말해야 합니다."},
  // 수학 (20문항)
  {"subject":"수학","question":"자연수의 나눗셈 3 ÷ 5를 분수로 바르게 나타낸 것은?","choices":["3/5","1/5","5/3","3/8"],"answer":0,"explain":"자연수 ÷ 자연수에서 나누어지는 수는 분자, 나누는 수는 분모가 되어 3/5입니다."},
  {"subject":"수학","question":"분수의 나눗셈 (2/5) ÷ (1/5)의 몫은 얼마인가요?","choices":["10","1","2","5"],"answer":2,"explain":"분모가 같으므로 분자끼리 나누면 2 ÷ 1 = 2입니다."},
  {"subject":"수학","question":"분수의 나눗셈 (3/4) ÷ (1/2)을 계산한 값은?","choices":["6/8","2/3","3/8","3/2"],"answer":3,"explain":"(3/4) ÷ (1/2) = (3/4) × 2 = 6/4 = 3/2입니다."},
  {"subject":"수학","question":"모든 각기둥의 옆면의 모양은 항상 어떤 도형인가요?","choices":["오각형","직사각형","삼각형","원"],"answer":1,"explain":"각기둥은 두 밑면이 평행하고 합동이며, 옆면은 모두 직사각형입니다."},
  {"subject":"수학","question":"오각뿔의 꼭짓점은 모두 몇 개인가요?","choices":["10개","5개","6개","15개"],"answer":2,"explain":"n각뿔의 꼭짓점 수는 n + 1개이므로 오각뿔은 5 + 1 = 6개입니다."},
  {"subject":"수학","question":"소수의 나눗셈 3.6 ÷ 0.9의 몫은 얼마인가요?","choices":["0.04","4","0.4","40"],"answer":1,"explain":"나누어지는 수와 나누는 수에 똑같이 10을 곱하면 36 ÷ 9 = 4입니다."},
  {"subject":"수학","question":"비 \"3 : 5\"에서 기준량은 얼마인가요?","choices":["3","15","8","5"],"answer":3,"explain":"비 a : b에서 뒤에 있는 b가 기준량, 앞에 있는 a가 비교하는 양입니다."},
  {"subject":"수학","question":"비 \"3 : 4\"의 비율을 소수로 바르게 나타낸 것은?","choices":["0.75","0.34","1.33","0.25"],"answer":0,"explain":"비율은 (비교하는 양) ÷ (기준량) = 3 ÷ 4 = 0.75입니다."},
  {"subject":"수학","question":"비율 3/5과 크기가 같은 백분율은?","choices":["60%","50%","30%","75%"],"answer":0,"explain":"3/5 = 60/100이므로 백분율로 60%입니다."},
  {"subject":"수학","question":"정가가 10,000원인 필통을 8,000원에 할인하여 판다면 할인율은 몇 %인가요?","choices":["10%","25%","80%","20%"],"answer":3,"explain":"할인 금액은 2,000원이므로 할인율은 (2,000 ÷ 10,000) × 100 = 20%입니다."},
  {"subject":"수학","question":"전체에 대한 각 부분의 비율을 한눈에 비교하기 가장 좋은 그래프는?","choices":["막대그래프","꺾은선그래프","줄기와 잎 그림","띠그래프"],"answer":3,"explain":"띠그래프와 원그래프는 전체(100%)에서 각 항목이 차지하는 비율을 한눈에 보여 줍니다."},
  {"subject":"수학","question":"가로 5 cm, 세로 4 cm, 높이 3 cm인 직육면체의 부피는?","choices":["60 cm³","12 cm³","94 cm³","47 cm³"],"answer":0,"explain":"직육면체의 부피 = 가로 × 세로 × 높이 = 5 × 4 × 3 = 60 cm³입니다."},
  {"subject":"수학","question":"부피의 단위 1 m³는 몇 cm³와 같나요?","choices":["10,000 cm³","1,000 cm³","100 cm³","1,000,000 cm³"],"answer":3,"explain":"1 m = 100 cm이므로 1 m³ = 100 × 100 × 100 = 1,000,000 cm³입니다."},
  {"subject":"수학","question":"비례식 \"2 : 3 = 6 : □\"에서 □ 안에 알맞은 수는?","choices":["9","8","12","6"],"answer":0,"explain":"외항의 곱(2 × □)과 내항의 곱(3 × 6 = 18)이 같으므로 □ = 9입니다."},
  {"subject":"수학","question":"비 \"12 : 18\"을 가장 간단한 자연수의 비로 나타낸 것은?","choices":["6 : 9","2 : 3","4 : 6","3 : 2"],"answer":1,"explain":"전항과 후항을 최대공약수 6으로 나누면 2 : 3입니다."},
  {"subject":"수학","question":"사탕 20개를 형과 동생이 3 : 2로 비례배분할 때 형이 받는 사탕은 몇 개인가요?","choices":["15개","10개","12개","8개"],"answer":2,"explain":"20 × 3/(3+2) = 20 × 3/5 = 12개입니다."},
  {"subject":"수학","question":"원주율을 3.1로 계산할 때, 지름이 10 cm인 원의 둘레(원주)는?","choices":["62 cm","15.5 cm","310 cm","31 cm"],"answer":3,"explain":"원주 = 지름 × 원주율 = 10 × 3.1 = 31 cm입니다."},
  {"subject":"수학","question":"원의 반지름의 길이가 2배로 커지면, 원의 넓이는 원래 넓이의 몇 배가 되나요?","choices":["2배","4배","8배","3배"],"answer":1,"explain":"원의 넓이는 반지름 × 반지름 × 원주율이므로 반지름이 2배가 되면 넓이는 2 × 2 = 4배가 됩니다."},
  {"subject":"수학","question":"원기둥의 전개도에서 옆면을 펼친 모양은 어떤 도형인가요?","choices":["삼각형","직사각형","부채꼴","원"],"answer":1,"explain":"원기둥의 전개도는 합동인 두 개의 원(밑면)과 하나의 직사각형(옆면)으로 이루어집니다."},
  {"subject":"수학","question":"\"15 이상 18 미만\"인 자연수를 모두 바르게 고른 것은?","choices":["15, 16, 17, 18","16, 17","15, 16, 17","16, 17, 18"],"answer":2,"explain":"\"이상\"은 그 수를 포함(15 포함)하고, \"미만\"은 그 수를 포함하지 않으므로(18 제외) 15, 16, 17입니다."}
];

const EXPLAIN_MAP = new Map(DEFAULT_QUIZZES.map((q) => [q.question, q.explain]));

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = a[i]; a[i] = a[j]; a[j] = tmp;
  }
  return a;
}

// 정답 번호 편향(2번 찍기) 방지를 위해 출제할 때마다 4개 보기를 무작위로 섞어 반환한다
function shuffleChoices(q) {
  const order = shuffle([0, 1, 2, 3]);
  return {
    subject: q.subject,
    question: q.question,
    choices: order.map((idx) => q.choices[idx]),
    answer: order.indexOf(q.answer),
    explain: q.explain || ''
  };
}

function sanitizeQuiz(item) {
  if (!item || typeof item.question !== 'string' || !Array.isArray(item.choices) || item.choices.length < 4) return null;
  const question = item.question.trim().slice(0, 140);
  const choices = item.choices.slice(0, 4).map((c) => String(c ?? '').trim().slice(0, 60));
  if (!question || choices.some((c) => !c)) return null;
  const rawAns = Number(item.answer);
  const answer = Number.isFinite(rawAns) ? Math.max(0, Math.min(3, Math.round(rawAns))) : 0;
  return {
    subject: String(item.subject || '우리반').trim().slice(0, 12) || '우리반',
    question,
    choices,
    answer,
    explain: String(item.explain || EXPLAIN_MAP.get(question) || '').trim().slice(0, 120)
  };
}

class ServerQuizStore {
  constructor() {
    this.quizzes = this._load();
    this.deckBySubject = new Map();
    this.lastPickedQuestion = null;
  }

  _load() {
    try {
      if (fs.existsSync(CUSTOM_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CUSTOM_FILE, 'utf8'));
        if (Array.isArray(parsed) && parsed.length > 0) {
          const cleaned = parsed.map(sanitizeQuiz).filter(Boolean);
          if (cleaned.length > 0) return cleaned;
        }
      }
    } catch (e) { /* ignore */ }
    return DEFAULT_QUIZZES.map((q) => ({ ...q, choices: [...q.choices] }));
  }

  _save() {
    try {
      fs.writeFileSync(CUSTOM_FILE, JSON.stringify(this.quizzes, null, 2), 'utf8');
    } catch (e) { /* ignore */ }
  }

  getAll() {
    return this.quizzes;
  }

  isDefaultBank() {
    if (this.quizzes.length !== DEFAULT_QUIZZES.length) return false;
    return this.quizzes[0] && this.quizzes[0].question === DEFAULT_QUIZZES[0].question
      && this.quizzes[this.quizzes.length - 1].question === DEFAULT_QUIZZES[DEFAULT_QUIZZES.length - 1].question;
  }

  getSubjects() {
    const set = new Set(['전체']);
    this.quizzes.forEach((q) => { if (q.subject) set.add(q.subject); });
    return Array.from(set);
  }

  // 중복 방지 셔플 덱 + 보기 순서 셔플
  pickRandom(subject = '전체') {
    const key = subject && subject !== '전체' ? subject : '전체';
    let deck = this.deckBySubject.get(key);
    if (!deck || deck.length === 0) {
      let pool = key !== '전체' ? this.quizzes.filter((q) => q.subject === key) : this.quizzes;
      if (pool.length === 0) pool = this.quizzes;
      if (pool.length === 0) return shuffleChoices(DEFAULT_QUIZZES[0]);
      deck = shuffle(pool);
      if (deck.length > 1 && deck[deck.length - 1].question === this.lastPickedQuestion) {
        const swap = deck.pop();
        deck.unshift(swap);
      }
      this.deckBySubject.set(key, deck);
    }
    const picked = deck.pop();
    this.lastPickedQuestion = picked.question;
    return shuffleChoices(picked);
  }

  addQuiz(item) {
    if (this.quizzes.length >= MAX_QUIZZES) return false;
    const clean = sanitizeQuiz(item);
    if (!clean) return false;
    this.quizzes.unshift(clean);
    this.deckBySubject.clear();
    this._save();
    return true;
  }

  removeQuiz(idx) {
    if (this.quizzes.length <= 1 || idx < 0 || idx >= this.quizzes.length) return false;
    this.quizzes.splice(idx, 1);
    this.deckBySubject.clear();
    this._save();
    return true;
  }

  resetDefaults() {
    this.quizzes = DEFAULT_QUIZZES.map((q) => ({ ...q, choices: [...q.choices] }));
    this.deckBySubject.clear();
    this._save();
  }

  replaceAll(list) {
    if (!Array.isArray(list) || list.length === 0) return false;
    const cleaned = [];
    for (const item of list) {
      if (cleaned.length >= MAX_QUIZZES) break;
      const c = sanitizeQuiz(item);
      if (c) cleaned.push(c);
    }
    if (cleaned.length === 0) return false;
    this.quizzes = cleaned;
    this.deckBySubject.clear();
    this._save();
    return true;
  }

  bulkAdd(list) {
    if (!Array.isArray(list)) return 0;
    let added = 0;
    for (let i = list.length - 1; i >= 0; i--) {
      if (this.addQuiz(list[i])) added++;
    }
    return added;
  }
}

module.exports = { ServerQuizStore };
