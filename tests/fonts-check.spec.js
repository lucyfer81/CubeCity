import { expect, test } from '@playwright/test'

/**
 * 自托管 Orbitron 回归（92cc9d8）：
 * 1. 本地 /fonts/orbitron-latin.woff2 真实请求成功（preload 与 @font-face 共用同一 URL）
 * 2. 400/900 两端都能拿到「匹配且 loaded」的 FontFace——不能只靠 document.fonts.check()，
 *    它在系统存在同名回退字体时也可能返回 true
 * 3. Google Fonts 两个域名零请求
 */

// 代表性拉丁字符：落在 fonts.css 的 unicode-range（latin 切片）内，足够触发字体加载
const LATIN_SAMPLE = 'CITY 0123'

test('Orbitron 本地加载，无 Google 字体请求', async ({ page }) => {
  // 监听必须在导航前注册，否则会漏掉 preload 与首屏字体请求
  const thirdPartyFontRequests = []
  page.on('request', (req) => {
    if (/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(req.url()))
      thirdPartyFontRequests.push(req.url())
  })
  const localFont = page.waitForResponse(
    res => new URL(res.url()).pathname === '/fonts/orbitron-latin.woff2',
  )

  await page.addInitScript(() => localStorage.setItem('cubecity_first_visit', 'true'))
  await page.goto('/')
  await page.waitForLoadState('networkidle')

  // 本地字体文件请求成功且非空
  const fontResponse = await localFont
  expect(fontResponse.ok()).toBe(true)
  expect((await fontResponse.body()).length, 'woff2 文件不能是空响应').toBeGreaterThan(0)

  // document.fonts.load() 返回匹配到的 FontFace 列表，可变字重 400–900 两端各验一次
  const faces = await page.evaluate(async (sample) => {
    return Promise.all(
      ['400', '900'].map(async (weight) => {
        const matched = await document.fonts.load(`${weight} 16px Orbitron`, sample)
        return matched.map(fontFace => ({
          family: fontFace.family,
          weight: fontFace.weight,
          status: fontFace.status,
        }))
      }),
    )
  }, LATIN_SAMPLE)

  for (const [index, weight] of ['400', '900'].entries()) {
    expect(faces[index].length, `Orbitron ${weight} 的 load() 返回不能为空`).toBeGreaterThan(0)
    for (const fontFace of faces[index]) {
      expect(fontFace.family).toBe('Orbitron')
      expect(fontFace.status, `Orbitron ${weight} 须为 loaded`).toBe('loaded')
    }
  }

  expect(thirdPartyFontRequests).toEqual([])
})
