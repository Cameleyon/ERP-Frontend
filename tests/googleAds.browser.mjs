import assert from "node:assert/strict"
import { createRequire } from "node:module"
import { join } from "node:path"
import { readFile } from "node:fs/promises"
import { homepageCopy } from "../src/i18n/homepageCopy.ts"

const { chromium } = createRequire(import.meta.url)("playwright")
const build = process.env.GOOGLE_ADS_BROWSER_BUILD
if (!build) throw Error("Use a local build explicitly configured for the synthetic preview IDs")
await readFile(join(build, "index.html"))
const host = "https://google-ads-consent-test.vercel.app"
const testId = "AW-12345678901"
const testLabel = "synthetic-label"
const testEmail = "owner@example.invalid"
const pendingId = "12345678-1234-4234-8234-123456789012"
const user = { id: 44, companyId: 40, role: "CASHIER", companyName: "Synthetic store",
  firstName: "Demo", lastName: "User", termsAccepted: true, companyCurrencyCode: "USD", locations: [] }
const browser = await chromium.launch({ channel: "msedge", headless: true })

try {
  for (const scenario of ["accept", "decline", "withdraw", "google-failure", "meta-failure", "campaign", "google-campaign-decline", "meta-campaign-decline"]) {
    const context = await browser.newContext({ viewport: { width: scenario === "campaign" ? 320 : 390, height: 844 } })
    const page = await context.newPage()
    const errors = [], requests = [], analyticsEvents = []
    let googleLoads = 0, metaLoads = 0, verified = false, initialReject = true
    page.on("pageerror", error => errors.push(error.message))
    // An acceptance from the older, Meta-only banner must not enable Google Ads.
    await page.addInitScript(() => sessionStorage.setItem("cameleyon-marketing-consent-session-v1", "accepted"))
    if (scenario === "campaign") await page.addInitScript(() => sessionStorage.setItem("cameleyon-marketing-consent-session-v2", "accepted"))
    await page.route("**/*", async route => {
      const req = route.request(), url = new URL(req.url()), path = url.pathname
      if (url.hostname === "www.googletagmanager.com") {
        googleLoads++
        assert.equal(url.searchParams.get("id"), testId)
        if (scenario === "google-failure") return route.abort()
        return route.fulfill({ contentType: "application/javascript", body: "window.googleSdkFixtureLoaded = true;" })
      }
      if (url.hostname === "connect.facebook.net") {
        metaLoads++
        if (scenario === "meta-failure") return route.abort()
        return route.fulfill({ contentType: "application/javascript", body: "window.metaSdkFixtureLoaded = true;" })
      }
      if (path.startsWith("/api/")) {
        const headers = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS" }
        if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers })
        const reply = (json, status = 200) => route.fulfill({ json, status, headers })
        requests.push(path)
        if (path.endsWith("/signup-company/confirm")) {
          if (!verified) return reply({ verified: false, expired: false, requiresRestart: false, attemptsRemaining: 2,
            signup: null, errorCode: "INVALID_CODE" })
          return reply({ verified: true, expired: false, requiresRestart: false, attemptsRemaining: 2,
            signup: { companyId: 40, adminEmail: testEmail } })
        }
        if (path.endsWith("/signup-company")) {
          if (initialReject) return reply({ code: "INTERNAL_ERROR" }, 500)
          return reply({ pendingSignupId: pendingId, adminEmail: testEmail, attemptsRemaining: 3,
            expiresAt: new Date(Date.now() + 600000).toISOString() }, 201)
        }
        if (path === "/api/auth/login") return reply({ token: "synthetic-session", user })
        if (path === "/api/auth/me") return reply(user)
        if (path === "/api/company/subscription") return reply({ status: "ACTIVE" })
        if (path === "/api/company/locations") return reply([])
        if (path === "/api/analytics/visit") {
          analyticsEvents.push(req.postDataJSON())
          return route.fulfill({ status: 204, headers })
        }
        return reply([])
      }
      if (url.origin !== host) return route.abort()
      if (/^\/(en|fr|es)(\/privacy)?$/.test(path)) return route.fulfill({ path: join(build, "index.html") })
      if (/^\/assets\/[\w.-]+$/.test(path)) return route.fulfill({ path: join(build, path.slice(1)) })
      return route.abort()
    })
    const conversions = () => page.evaluate(() => (window.dataLayer ?? []).map(args => Array.from(args))
      .filter(args => args[0] === "event" && args[1] === "conversion"))
    if (scenario === "accept") {
      for (const [language, description, choice] of [
        ["en", "We use optional third-party marketing cookies to measure advertising performance and improve our campaigns. You can accept or decline these cookies.", "Accept"],
        ["fr", "Nous utilisons des cookies marketing facultatifs de services tiers pour mesurer les performances de nos publicités et améliorer nos campagnes. Vous pouvez accepter ou refuser ces cookies.", "Accepter"],
        ["es", "Utilizamos cookies de marketing opcionales de servicios de terceros para medir el rendimiento de nuestros anuncios y mejorar nuestras campañas. Puede aceptar o rechazar estas cookies.", "Aceptar"],
      ]) {
        await page.goto(host + "/" + language)
        await page.getByRole("button", { name: choice, exact: true }).waitFor()
        assert.ok((await page.locator(".marketing-preferences").innerText()).includes(description))
        const privacyLink = page.locator(".marketing-preferences a")
        assert.equal(await privacyLink.getAttribute("href"), `/${language}/privacy`)
        assert.equal(await page.locator(".marketing-preferences p").innerText(), `${description} ${await privacyLink.innerText()}`)
        assert.doesNotMatch(await page.locator(".marketing-preferences").innerText(), /\b(Google|Meta)\b/i)
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
        await page.goto(host + "/" + language + "/privacy")
        await page.getByRole("heading", { level: 1 }).waitFor()
        assert.match(await page.locator("main").innerText(), /third-party|services tiers|servicios de terceros/)
        assert.match(await page.locator("main").innerText(), /campaign and cookie identifiers|identifiants de campagne et de cookies|identificadores de campañas y cookies/)
        assert.doesNotMatch(await page.locator("main").innerText(), /\b(Google|Meta)\b/i)
        assert.equal(googleLoads + metaLoads, 0)
      }
    }
    const source = scenario === "campaign" || scenario === "google-campaign-decline" ? "GOOGLE" :
      scenario === "meta-campaign-decline" ? "META" : null
    await page.goto(host + "/en" + (source === "GOOGLE" ?
      "?utm_source=youtube&utm_medium=paid_video&utm_id=12345678901234567890&gclid=CjwKCAiABC123456789&gbraid=0AAAAABC123456789&wbraid=0AAAAxyz123456789&gad_source=1&gad_campaignid=12345678901234567890" :
      source === "META" ? "?utm_source=ig&utm_medium=paid_social&fbclid=0AAAAABC123456789" : ""))
    await page.getByRole("button", { name: "Accept", exact: true }).waitFor()
    assert.equal(await page.locator(".marketing-preferences p").innerText(), "We use optional third-party marketing cookies to measure advertising performance and improve our campaigns. You can accept or decline these cookies. Privacy details")
    assert.match(await page.locator(".marketing-preferences").innerText(), /third-party/)
    assert.doesNotMatch(await page.locator(".marketing-preferences").innerText(), /\b(Google|Meta)\b/i)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    assert.equal(googleLoads, 0)
    assert.equal(metaLoads, 0)
    const choice = scenario.endsWith("decline") ? "Decline" : "Accept"
    await page.getByRole("button", { name: choice, exact: true }).click()
    if (choice === "Accept") {
      await page.waitForFunction(campaign => !!window.gtag && (campaign || !!window.fbq), scenario === "campaign")
      if (scenario !== "google-failure") await page.waitForFunction(() => window.googleSdkFixtureLoaded)
      else await page.waitForFunction(() => window.dataLayer?.length === 0)
    }
    if (scenario === "withdraw") {
      await page.getByRole("link", { name: "Privacy", exact: true }).click()
      await page.getByRole("button", { name: "Withdraw marketing consent" }).click()
      await page.getByRole("status").getByText("Marketing measurement is off for this session.").waitFor()
      await page.getByRole("link", { name: "Back to home" }).click()
      await page.locator(".home-hero").waitFor()
      assert.equal(await page.evaluate(() => typeof window.gtag), "undefined")
      assert.equal(await page.evaluate(() => typeof window.fbq), "undefined")
      assert.equal(await page.locator(".marketing-preferences").count(), 0)
    }
    assert.deepEqual(await conversions(), [])
    await page.locator(".home-hero").getByRole("button", { name: homepageCopy.en.signup }).click()
    const form = page.locator(".public-signup-form")
    await form.getByRole("button", { name: "Create my account", exact: true }).click()
    assert.equal(requests.filter(path => path.endsWith("/signup-company")).length, 0)
    await form.locator("input[autocomplete=organization]").fill("Synthetic business")
    await form.locator("input[type=email]").fill(testEmail)
    await form.locator("input[type=password]").fill("synthetic-password")
    await form.locator(".terms-acceptance input").check()
    await form.getByRole("button", { name: "Create my account", exact: true }).click()
    await page.getByRole("alertdialog").waitFor()
    assert.deepEqual(await conversions(), [])
    await page.keyboard.press("Escape")
    await page.getByRole("alertdialog").waitFor({ state: "detached" })
    initialReject = false
    await form.getByRole("button", { name: "Create my account", exact: true }).click()
    const dialog = page.locator("dialog[open]")
    await dialog.locator("input[autocomplete=one-time-code]").fill("123456")
    await dialog.getByRole("button", { name: "Confirm code", exact: true }).click()
    await dialog.locator("[role=alert]").waitFor()
    assert.deepEqual(await conversions(), [])
    verified = true
    await dialog.locator("input[autocomplete=one-time-code]").fill("123456")
    await dialog.getByRole("button", { name: "Confirm code", exact: true }).click()
    await page.locator("input[autocomplete=username]").waitFor()
    if (source) {
      await page.waitForResponse(response => response.url().endsWith("/api/analytics/visit"), { timeout: 1000 }).catch(() => {})
      const completed = analyticsEvents.filter(event => event.eventType === "COMPLETED")
      assert.equal(completed.length, 1)
      assert.equal(completed[0].acquisitionChannel, source)
      assert.ok(analyticsEvents.some(event => !event.eventType && event.acquisitionChannel === source))
      assert.ok(analyticsEvents.some(event => event.eventType === "FORM_SUBMITTED" && event.acquisitionChannel === source))
      assert.ok(analyticsEvents.every(event => Object.keys(event).every(key =>
        ["visitId", "visitorId", "eventType", "attemptId", "reasonCode", "acquisitionChannel"].includes(key))))
      assert.ok(!JSON.stringify(analyticsEvents).includes(testEmail))
    }
    assert.equal(await page.locator("input[autocomplete=username]").inputValue(), testEmail)
    const events = await conversions()
    const expected = choice === "Accept" && scenario !== "google-failure" && scenario !== "withdraw"
    assert.equal(events.length, expected ? 1 : 0)
    if (expected) {
      assert.deepEqual(events[0].slice(0, 2), ["event", "conversion"])
      const payload = events[0][2]
      assert.deepEqual(Object.keys(payload).sort(), ["currency", "send_to", "transaction_id", "user_data", "value"])
      assert.deepEqual(payload.user_data, {})
      assert.equal(payload.send_to, `${testId}/${testLabel}`)
      assert.equal(payload.currency, "CAD")
      assert.equal(payload.value, 1)
      assert.match(payload.transaction_id, /^[0-9a-f-]{36}$/)
      assert.ok(!JSON.stringify(events).includes(testEmail))
    }
    if (choice === "Accept" && scenario !== "meta-failure" && scenario !== "withdraw" && scenario !== "campaign") {
      assert.equal(await page.evaluate(() => window.fbq.queue.filter(args => args[2] === "CompleteRegistration").length), 1)
    }
    await page.locator("input[type=password]").fill("synthetic-password")
    await page.locator(".login-form button[type=submit]").click()
    await page.locator(".internal-shell").waitFor()
    if (choice === "Accept") {
      // The authenticated document must not contain either provider's public SDK.
      assert.equal(await page.evaluate(() => typeof window.gtag), "undefined")
      assert.equal(await page.evaluate(() => typeof window.fbq), "undefined")
    }
    assert.equal(googleLoads, choice === "Accept" ? 1 : 0)
    assert.equal(metaLoads, choice === "Accept" && scenario !== "campaign" ? 1 : 0)
    assert.deepEqual(errors, [])
    await context.close()
    console.log("PASS signup, consent, provider failures and clean login:", scenario)
  }
} finally { await browser.close() }
