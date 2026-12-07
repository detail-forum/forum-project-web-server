import { test, expect } from '@playwright/test'
import { createVerifiedUser, login } from './support'

/** 지금부터 minutes분 뒤의 한국 시각을 datetime-local 값("YYYY-MM-DDTHH:mm")으로 */
function kst(minutes: number) {
  const parts = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).format(new Date(Date.now() + minutes * 60_000))
  return parts.replace(' ', 'T')
}

test('모각코: 모임에서 일정 열기 → 메인에 진행 중으로 노출 → 참여 신청(모임 자동 가입) → 목표·결과 기록 → 피드·잔디', async ({ browser, request }) => {
  const owner = await createVerifiedUser(request, 'mgo')
  const member = await createVerifiedUser(request, 'mgm')

  // 1. 주인이 모임을 만들고 지금 진행 중인 일정을 연다.
  const ownerPage = await (await browser.newContext()).newPage()
  await login(ownerPage, owner)
  await ownerPage.goto('/social-gathering/create')
  await ownerPage.getByPlaceholder('모임 이름을 입력하세요 (2자 이상)').fill(`모각코 모임 ${Date.now()}`)
  await ownerPage.getByRole('button', { name: '모임 만들기' }).click()
  await ownerPage.waitForURL(/\/social-gathering\/\d+$/)
  const groupUrl = new URL(ownerPage.url()).pathname

  const title = `E2E 백엔드 모각코 ${Date.now()}`
  await ownerPage.getByRole('button', { name: '+ 일정 만들기' }).click()
  await ownerPage.getByLabel('제목').fill(title)
  await ownerPage.getByLabel('시작').fill(kst(-10))
  await ownerPage.getByLabel('끝', { exact: true }).fill(kst(120))
  await ownerPage.getByLabel('장소 또는 온라인 링크').fill('https://meet.example.com/e2e')
  await ownerPage.getByRole('button', { name: '일정 만들기', exact: true }).click()
  const ownerCard = ownerPage.getByRole('article', { name: title })
  await expect(ownerCard).toBeVisible()
  await expect(ownerCard.getByText('진행 중')).toBeVisible()

  // 2. 로그인하지 않은 방문자도 메인에서 진행 중인 모각코를 본다.
  const guestPage = await (await browser.newContext()).newPage()
  await guestPage.goto('/')
  const guestCard = guestPage.getByRole('article', { name: title })
  await expect(guestCard).toBeVisible()
  await expect(guestCard.getByRole('link', { name: '온라인 참여 링크' })).toHaveAttribute('href', 'https://meet.example.com/e2e')

  // 3. 회원이 메인에서 참여 신청한다.
  const page = await (await browser.newContext()).newPage()
  await login(page, member)
  const card = page.getByRole('article', { name: title })
  await card.getByRole('button', { name: '참여 신청' }).click()
  await expect(card.getByRole('button', { name: '참여 취소' })).toBeVisible()
  // 연 사람(자동 참여) + 방금 신청한 회원
  await expect(card.getByText('2명 참여')).toBeVisible()

  // 4. 목표를 적고 그 일정에서 시작 → 결과를 적고 완료.
  const goal = `JPA N+1 잡기 ${Date.now()}`
  await page.getByPlaceholder('오늘 목표 (예: JPA N+1 문제 해결)').fill(goal)
  await page.getByLabel('어디서 할지').selectOption({ label: `${await card.getByRole('link').first().innerText()} · ${title}` })
  await page.getByRole('button', { name: '시작', exact: true }).click()
  await expect(page.getByRole('region', { name: '내 기록' }).getByText(goal)).toBeVisible()
  await page.getByPlaceholder('오늘 한 것 (선택)').fill('fetch join으로 해결')
  await page.getByRole('button', { name: '완료하고 기록하기' }).click()

  // 5. 피드에 모임 이름과 함께 올라가고, 잔디·연속 기록이 1이 된다.
  const feed = page.getByRole('region', { name: '최근 활동' })
  const item = feed.getByRole('listitem').filter({ hasText: goal })
  await expect(item).toBeVisible()
  await expect(item.getByText('fetch join으로 해결')).toBeVisible()
  await expect(page.getByRole('img', { name: /연속 1일/ })).toBeVisible()

  // 5-1. 오타가 있으면 피드에서 바로 고친다 (내 활동에만 수정 버튼이 있다).
  await item.getByRole('button', { name: '활동 수정' }).click()
  await feed.getByPlaceholder('결과 (선택)').fill('fetch join으로 N+1 해결')
  await feed.getByRole('button', { name: '저장' }).click()
  await expect(feed.getByText('fetch join으로 N+1 해결')).toBeVisible()

  // 6. 내 기록에서 '내 프로필'로 가면 다른 사람이 보는 프로필에도 같은 기록이 있다.
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/panel.png`, fullPage: true })
  await page.getByRole('link', { name: '내 프로필' }).click()
  await page.waitForURL(`/users/${member.username}`)
  const record = page.getByRole('region', { name: '모각코 기록' })
  await expect(record.getByText(goal)).toBeVisible()
  await expect(record.getByRole('img', { name: /연속 1일/ })).toBeVisible()
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/profile.png`, fullPage: true })
  // 로그인하지 않은 사람도 같은 기록을 본다.
  await guestPage.goto(`/users/${member.username}`)
  const guestRecord = guestPage.getByRole('region', { name: '모각코 기록' })
  await expect(guestRecord.getByText(goal)).toBeVisible()
  await expect(guestRecord.getByText('fetch join으로 N+1 해결')).toBeVisible()
  // 남의 기록에는 수정·삭제 버튼이 없다.
  await expect(guestRecord.getByRole('button', { name: '활동 삭제' })).toHaveCount(0)

  // 6-1. 타임라인으로 크게 보면 날짜 아래에 같은 활동이 있다.
  await record.getByRole('link', { name: /타임라인 크게 보기/ }).click()
  await page.waitForURL(`/users/${member.username}/timeline`)
  await expect(page.getByRole('main').getByText(goal)).toBeVisible()
  await page.goto(`/users/${member.username}`)

  // 6-2. 내 프로필에서 지우면 기록과 잔디에서 빠진다.
  page.once('dialog', (d) => d.accept())
  await record.getByRole('button', { name: '활동 삭제' }).click()
  await expect(record.getByText(goal)).toHaveCount(0)
  await expect(record.getByRole('img', { name: /연속 0일/ })).toBeVisible()

  // 7. 참여 신청하면서 모임에도 가입됐다.
  await page.goto(groupUrl)
  await expect(page.getByRole('button', { name: '탈퇴하기' })).toBeVisible()
})

test('관리자가 아니면 일정 만들기 버튼이 없다', async ({ browser, request }) => {
  const owner = await createVerifiedUser(request, 'mga')
  const other = await createVerifiedUser(request, 'mgb')
  const ownerPage = await (await browser.newContext()).newPage()
  await login(ownerPage, owner)
  await ownerPage.goto('/social-gathering/create')
  await ownerPage.getByPlaceholder('모임 이름을 입력하세요 (2자 이상)').fill(`권한 모임 ${Date.now()}`)
  await ownerPage.getByRole('button', { name: '모임 만들기' }).click()
  await ownerPage.waitForURL(/\/social-gathering\/\d+$/)

  const page = await (await browser.newContext()).newPage()
  await login(page, other)
  await page.goto(new URL(ownerPage.url()).pathname)
  await expect(page.getByRole('heading', { name: '모각코 일정' })).toBeVisible()
  await expect(page.getByRole('button', { name: '+ 일정 만들기' })).toHaveCount(0)
})
