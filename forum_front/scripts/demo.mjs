// 시연용 로컬 환경: 백엔드(MySQL·Mailpit·Spring)를 Docker로 띄우고 시연 데이터를 넣는다.
// 실행: npm run demo  → 그다음 npm run dev:demo 로 프론트(3300)를 띄운다. (.env.local이 로컬 API를 가리켜야 한다)
// 끄기: npm run demo:down   (데이터는 컨테이너와 함께 사라진다)
// 운영 DB로: npm run demo:prod (아래 prodMode 설명). 시연 DB로 돌아가려면 다시 npm run demo.
import { execSync, spawnSync } from 'node:child_process'
import { mkdirSync, openSync, closeSync, readFileSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const COMPOSE = `docker compose -p forum-demo -f "${path.join(here, '..', 'e2e', 'docker-compose.yml')}"`
const API = 'http://localhost:18081'
const MAILPIT = 'http://localhost:18025'
const PASSWORD = 'demo1234!'
// 다른 프로젝트가 흔히 쓰는 3000·3001과 겹치지 않게 시연 프론트는 3300에서 띄운다 (npm run dev:demo).
// 다른 포트의 프론트로 시연하려면 DEMO_FRONT_URL 로 바꾼다 (메일 링크·GitHub 로그인 후 돌아올 주소).
const FRONT_URL = process.env.DEMO_FRONT_URL || 'http://localhost:3300'

if (process.argv[2] === 'down') {
  execSync(`${COMPOSE} down -v`, { stdio: 'inherit' })
  process.exit(0)
}

/**
 * 운영 DB 직결 모드. 로컬의 새 서버가 운영 DB를 읽고 쓴다 (테이블 자동 생성 포함).
 * 1) 연결 전에 운영 DB 전체를 ~/forum-db-backups/ 에 덤프한다 (실패하면 연결하지 않는다)
 * 2) 시간대 점검값을 보여 준다
 * 3) 서버를 운영 DB로 다시 띄운다. 시연 데이터는 넣지 않고, 메일은 로컬 수신함(Mailpit)으로만 간다.
 * 비밀번호는 인자로 넘기지 않고 환경 변수로만 받는다 (프로세스 목록·셸 기록에 남지 않게).
 */
if (process.argv[2] === 'prod') {
  const { PROD_DB_HOST, PROD_DB_PORT = '3306', PROD_DB_NAME, PROD_DB_USER, PROD_DB_PASSWORD } = process.env
  if (!PROD_DB_HOST || !PROD_DB_NAME || !PROD_DB_USER || !PROD_DB_PASSWORD) {
    console.error('PROD_DB_HOST, PROD_DB_NAME, PROD_DB_USER, PROD_DB_PASSWORD (PROD_DB_PORT 기본 3306) 환경 변수가 필요합니다.')
    process.exit(1)
  }
  // 컨테이너 안에서 이 PC의 localhost(예: SSH 터널)는 host.docker.internal 이다.
  const host = ['localhost', '127.0.0.1'].includes(PROD_DB_HOST) ? 'host.docker.internal' : PROD_DB_HOST
  const env = { ...process.env, MYSQL_PWD: PROD_DB_PASSWORD }
  const client = (tool, args) =>
    `docker run --rm -i -e MYSQL_PWD mysql:8.4 ${tool} -h ${host} -P ${PROD_DB_PORT} -u ${PROD_DB_USER} --default-character-set=utf8mb4 ${args}`

  const dir = path.join(os.homedir(), 'forum-db-backups')
  mkdirSync(dir, { recursive: true })
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const file = path.join(dir, `${PROD_DB_NAME}-${stamp}.sql`)
  console.log(`▶ 운영 DB 백업 중 → ${file}`)
  const fd = openSync(file, 'w')
  const dump = spawnSync(
    client('mysqldump', `--single-transaction --routines --triggers --no-tablespaces --set-gtid-purged=OFF ${PROD_DB_NAME}`),
    { shell: true, env, stdio: ['ignore', fd, 'inherit'] },
  )
  closeSync(fd)
  const tail = readFileSync(file, 'utf8').slice(-200)
  if (dump.status !== 0 || !tail.includes('Dump completed')) {
    console.error('✖ 백업에 실패해서 운영 DB에 연결하지 않았습니다.')
    process.exit(1)
  }
  console.log(`✔ 백업 완료 (${(statSync(file).size / 1024).toFixed(0)} KB)`)

  // 운영 서버가 UTC로 돌았다면 마지막 글 시각이 실제보다 약 9시간 이르다.
  const check = spawnSync(
    client('mysql', `-N -e "SET time_zone='+09:00'; SELECT NOW(), (SELECT MAX(create_datetime) FROM posts) FROM DUAL" ${PROD_DB_NAME}`),
    { shell: true, env, encoding: 'utf8' },
  )
  console.log(`▶ 시간대 점검 (지금 / 마지막 글): ${(check.stdout || check.stderr).trim()}`)

  const url = `jdbc:mysql://${host}:${PROD_DB_PORT}/${PROD_DB_NAME}?useSSL=false&allowPublicKeyRetrieval=true&serverTimezone=Asia/Seoul&characterEncoding=UTF-8`
  console.log('▶ 로컬 서버를 운영 DB로 다시 띄우는 중...')
  execSync(`${COMPOSE} up -d --build --wait server`, {
    stdio: 'inherit',
    env: { ...process.env, FRONT_URL, CORS_ORIGINS: 'http://localhost:[*]', DB_URL: url, DB_USERNAME: PROD_DB_USER, DB_PASSWORD: PROD_DB_PASSWORD },
  })
  console.log(`
──────────────────────────────────────────────
 ⚠ 로컬 서버가 운영 DB(${PROD_DB_HOST}/${PROD_DB_NAME})에 연결됐습니다. 여기서 만든 글·일정은 운영 데이터입니다.
  프론트      : npm run dev:demo → http://localhost:3300 (운영 계정으로 로그인)
  백업 파일   : ${file}
  되돌리기    : npm run demo   (시연 DB로 다시 연결)
──────────────────────────────────────────────`)
  process.exit(0)
}

console.log('▶ 백엔드 띄우는 중 (처음엔 서버 이미지 빌드로 몇 분 걸린다)...')
execSync(`${COMPOSE} up -d --build --wait`, { stdio: 'inherit', env: { ...process.env, FRONT_URL, CORS_ORIGINS: 'http://localhost:[*]' } })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function call(method, url, { token, body } = {}) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status} ${json.message ?? ''}`)
  return json.data
}

/** 지금부터 minutes분 뒤의 한국 시각 "YYYY-MM-DDTHH:mm" */
function kst(minutes) {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(Date.now() + minutes * 60_000)).replace(' ', 'T')
}

async function verificationToken(email) {
  for (let i = 0; i < 40; i++) {
    const { messages } = await (await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`)).json()
    for (const m of messages ?? []) {
      const msg = await (await fetch(`${MAILPIT}/api/v1/message/${m.ID}`)).json()
      const found = `${msg.HTML} ${msg.Text}`.match(/verify-email\?token=([\w-]+)/)
      if (found) return found[1]
    }
    await sleep(500)
  }
  throw new Error(`${email} 인증 메일이 오지 않았습니다.`)
}

async function user(username, nickname) {
  const email = `${username}@demo.test`
  try {
    await call('POST', '/auth/register', { body: { username, password: PASSWORD, nickname, email } })
    await call('GET', `/auth/verify-email?token=${await verificationToken(email)}`)
  } catch (e) {
    if (!String(e.message).includes('409') && !String(e.message).includes('이미')) throw e
  }
  const login = await call('POST', '/auth/login', { body: { username, password: PASSWORD } })
  return { username, nickname, token: login.accessToken }
}

// 이미 넣었으면 다시 넣지 않는다.
const existing = await call('GET', '/sessions')
if (existing.length > 0) {
  console.log('✔ 시연 데이터가 이미 있습니다.')
} else {
  console.log('▶ 시연 데이터 넣는 중...')
  const me = await user('demo', '시연자')
  const jimin = await user('jimin', '지민')
  const minsu = await user('minsu', '민수')
  const seoyeon = await user('seoyeon', '서연')

  const backend = await call('POST', '/group', { token: me.token, body: { name: '백엔드 모각코', description: '평일 저녁 Spring·JPA 위주로 같이 코딩해요. 시작할 때 목표, 끝날 때 결과를 남깁니다.' } })
  const algo = await call('POST', '/group', { token: seoyeon.token, body: { name: '알고리즘 아침반', description: '출근 전 1시간, 백준·프로그래머스 한 문제씩.' } })
  await call('POST', '/group', { token: jimin.token, body: { name: '프론트엔드 스터디', description: 'Next.js App Router와 React 19를 같이 파봅니다.' } })

  const live = await call('POST', `/group/${backend}/sessions`, { token: me.token, body: { title: '평일 밤 백엔드 모각코', startAt: kst(-40), endAt: kst(140), place: 'https://meet.google.com/demo-mogakco', capacity: 8 } })
  const algoLive = await call('POST', `/group/${algo}/sessions`, { token: seoyeon.token, body: { title: '오늘의 한 문제', startAt: kst(-20), endAt: kst(70), place: '강남역 스터디카페 3층' } })
  await call('POST', `/group/${backend}/sessions`, { token: me.token, body: { title: '주말 오전 집중 모각코', startAt: kst(60 * 24 + 60), endAt: kst(60 * 24 + 240), place: 'https://meet.google.com/demo-weekend', capacity: 6 } })
  await call('POST', `/group/${algo}/sessions`, { token: seoyeon.token, body: { title: '내일 아침 알고리즘', startAt: kst(60 * 15), endAt: kst(60 * 16) } })

  for (const u of [jimin, minsu]) await call('POST', `/sessions/${live}/participants`, { token: u.token })
  await call('POST', `/sessions/${algoLive}/participants`, { token: minsu.token })

  const done = [
    [jimin, live, 'JPA N+1 문제 잡기', 'fetch join이랑 @EntityGraph 비교해서 정리했어요'],
    [minsu, algoLive, '백준 골드 1문제', '다익스트라로 풀었습니다 🎉'],
    [seoyeon, null, 'Docker 멀티 스테이지 빌드 공부', '이미지 크기 1.2GB → 280MB'],
  ]
  for (const [u, sessionId, goal, result] of done) {
    const id = await call('POST', '/activities', { token: u.token, body: { goal, sessionId } })
    await call('POST', `/activities/${id}/complete`, { token: u.token, body: { result } })
  }
  // 진행 중인 활동 하나 (피드에는 안 나오고, 민수가 지금 하고 있는 상태)
  await call('POST', '/activities', { token: minsu.token, body: { goal: 'Redis 캐시 적용' } }).catch(() => {})

  const posts = [
    [jimin, 'Spring에서 N+1 문제 어떻게 잡으세요?', 'fetch join, @EntityGraph, batch size 중에 실무에서는 뭘 제일 많이 쓰시나요?', ['spring', 'jpa']],
    [seoyeon, 'Next.js App Router로 옮길 가치가 있을까요', 'Pages Router로 만든 서비스를 옮기려는데 경험 공유 부탁드립니다.', ['nextjs', 'react']],
    [minsu, '모각코 처음인데 목표는 어느 정도로 잡나요?', '너무 크게 잡으면 못 끝내고, 작게 잡으면 금방 끝나서 고민이에요.', ['모각코', '회고']],
  ]
  const postIds = []
  for (const [u, title, body, tags] of posts) {
    await call('POST', '/post', { token: u.token, body: { title, body, tags } })
  }
  const list = await call('GET', '/post?page=0&size=10&sortType=RESENT')
  for (const p of list.content) postIds.push(p.id)
  await call('POST', '/comment', { token: me.token, body: { postId: postIds[0], body: '한 시간 단위로 끝낼 수 있는 크기가 좋더라고요!' } })
  await call('POST', '/comment', { token: jimin.token, body: { postId: postIds[0], body: '저는 "테스트 하나 통과시키기" 정도로 잡아요' } })
  await call('POST', '/comment', { token: minsu.token, body: { postId: postIds[2], body: '저희 팀은 batch size를 기본으로 깔고 시작해요' } })

  // 시연자의 잔디: API로는 과거 시각을 만들 수 없어 지난 기록만 DB에 직접 넣는다.
  const pastGoals = [
    ['Spring Security 필터 체인 정리', '인증 흐름 그림으로 정리 완료'],
    ['테스트 코드 5개 작성', 'PostService 권한 테스트 추가'],
    ['백준 실버 2문제', 'BFS 두 문제 해결'],
    ['Docker Compose로 로컬 환경 만들기', 'MySQL·Redis 한 번에 띄우기 성공'],
    ['React Query 공식 문서 읽기', 'staleTime·cacheTime 차이 이해'],
    ['JPA 지연 로딩 복습', 'open-in-view 끄고 문제 정리'],
  ]
  const rows = []
  for (let d = 1; d <= 40; d++) {
    if (d % 7 === 3 || d % 11 === 5) continue
    for (let k = 0; k < 1 + (d % 3 === 0 ? 1 : 0); k++) {
      const [goal, result] = pastGoals[(d + k) % pastGoals.length]
      rows.push(`((SELECT id FROM users WHERE username='demo'), '${goal}', '${result}', DATE_SUB(NOW(), INTERVAL ${d} DAY), DATE_ADD(DATE_SUB(NOW(), INTERVAL ${d} DAY), INTERVAL 1 HOUR))`)
    }
  }
  const sql = `SET time_zone='+09:00'; INSERT INTO activities (user_id, goal, result, started_at, completed_at) VALUES ${rows.join(',')};`
  // 클라이언트 문자셋을 지정하지 않으면 한글이 latin1로 읽혀 깨진 채 저장된다.
  execSync(`${COMPOSE} exec -T mysql mysql --default-character-set=utf8mb4 -uforum -pforum-e2e forum`, { input: sql, stdio: ['pipe', 'ignore', 'inherit'] })
  console.log('✔ 시연 데이터를 넣었습니다.')
}

console.log(`
──────────────────────────────────────────────
 시연 준비 완료
  프론트      : npm run dev:demo → http://localhost:3300
  시연 계정   : demo / ${PASSWORD}   (다른 계정: jimin, minsu, seoyeon — 비밀번호 같음)
  메일 수신함 : ${MAILPIT}   (회원가입 시연 때 인증 메일이 여기로 온다)
  끄기        : npm run demo:down
──────────────────────────────────────────────`)
