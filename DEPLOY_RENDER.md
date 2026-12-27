# ☁️ Render 3분 배포 가이드 — 별빛 아레나 (16~30인 학급 멀티플레이)

교사 PC(유선랜)와 학생 크롬북(무선 Wi-Fi)이 분리된 학교 네트워크에서도 **Render 무료 플랜**으로 16~30명이 매끄럽게 접속할 수 있습니다.
(**🏰 학급 협동 보스 레이드 1~5단계+** · **🏆 16~30인 별빛 쇼다운 배틀로얄** 모두 지원!)

## 1. GitHub에 폴더 올리기
`C:\Users\ist02\.gemini\antigravity\scratch\starlight-arena` 폴더를 새 GitHub 저장소(Public 또는 Private)에 업로드합니다.
*(전체 용량 약 25MB · 외부 npm 의존성 0개 · 최대 파일 2.3MB로 Git LFS 없이 바로 업로드됩니다.)*

## 2. Render에 배포하기 (설정 거의 없음!)
1. [Render Dashboard](https://dashboard.render.com/) 로그인 → **New +** → **Web Service** (또는 **Blueprint** — `render.yaml` 자동 인식) 선택
2. 방금 올린 GitHub 저장소 연결
3. 아래 항목만 확인 후 **Create Web Service** 클릭:
   - **Runtime**: `Node`
   - **Build Command**: *(비워 두기 — 외부 패키지 설치 없음!)*
   - **Start Command**: `node server.js`
   - **Health Check Path**: `/health`
   - **Instance Type**: `Free`
   - **Environment Variable (권장)**: `TEACHER_PIN` = 선생님만 아는 4~6자리 숫자 *(공개 저장소에 비밀번호가 노출되지 않도록 `render.yaml`에서 기본값을 비웠습니다. Render 대시보드 → Environment에서 직접 설정해 주세요! 로컬 PC 테스트 시에는 미설정 시 `1111`로 동작합니다.)*

## 3. 수업 중 사용 순서
1. **수업 시작 1분 전**: 교사 PC에서 `https://내앱이름.onrender.com/teacher` 접속 *(무료 서버 깨우는 시간 약 20~40초)*
2. 교사 PIN **`1111`** 입력 → 전자칠판에 QR 코드와 짧은 주소가 표시됨!
3. **모드 선택**: 상단 모드 카드에서 **🏰 학급 협동 보스 레이드** 또는 **🏆 16인 별빛 쇼다운(배틀로얄)** 선택
   - 배틀로얄에서는 수풀에 숨은 학생이 **상대 화면과 전자칠판 모두에서 숨김 처리(칠판 컨닝 방지)** 되며, 독구름이 좁혀질수록 전자칠판 카메라가 안전지대로 자동 줌인됩니다.
   - 교사 전자칠판은 기본 **BGM ON + 전체 효과음 ON**, 학생 크롬북은 무이어폰 교실 에코·트래픽 방지를 위해 기본 **BGM OFF + 효과음 OFF**(이어폰 착용 학생만 켜기)로 동작합니다.
   - 크롬북 터치스크린·트랙패드 환경에 맞춰 **자동조준·자동공격 기본 ON**, 실제 화면을 터치할 때만 가상 조이스틱이 나타나는 하이브리드 조작을 지원합니다.
4. *(선택)* 이전에 만든 커스텀 퀴즈가 있다면 `⚙️ 설정 · 퀴즈 편집` → `📚 서버 퀴즈 편집` → **`☁️ 브라우저 백업 → 서버 복원`** 클릭!
5. **학생들**: 크롬북/태블릿에서 QR 스캔 또는 `https://내앱이름.onrender.com` 입력 → 별명·캐릭터 선택 후 입장!
6. 인원이 모이면 전자칠판에서 **`🚀 게임 시작!`** 클릭!

## 4. 같은 Wi-Fi(교실 LAN)에서 바로 테스트할 때
- `start-classroom.bat` 더블 클릭 (또는 터미널에서 `node server.js`) → 교사 화면(`http://localhost:3000/teacher.html`)이 자동 열립니다.
