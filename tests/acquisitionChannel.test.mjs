import assert from "node:assert/strict"
import { test } from "node:test"
import { classifyAcquisitionChannel, createAcquisitionChannel } from "../src/utils/acquisitionChannel.ts"

const google = "?utm_source=youtube&utm_medium=paid_video&utm_id=123&gclid=ABCdef123456789"
const meta = "?utm_source=ig&utm_medium=paid_social&fbclid=ABCdef123456789"

test("classifies acquisition links and click markers, rejects contradictory or unknown values", () => {
  for (const value of [google, "?gclid=ABCdef123456789", "?wbraid=ABCdef123456789", "?gbraid=ABCdef123456789", "?utm_source=Google"])
    assert.equal(classifyAcquisitionChannel(value), "GOOGLE")
  for (const value of [meta, "?fbclid=ABCdef123456789", "?utm_source=facebook", "?utm_source=msg"])
    assert.equal(classifyAcquisitionChannel(value), "META")
  for (const value of ["", "?utm_source=private@example.invalid", "?gclid=bad%40value", google + "&fbclid=ABCdef123456789", "?utm_source=google&utm_source=meta"])
    assert.equal(classifyAcquisitionChannel(value), null)
})

test("only coarse channel persists for the tab, explicit new arrivals replace it, privacy controls clear it", () => {
  const values = new Map()
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) }
  assert.equal(createAcquisitionChannel(google, storage).read(true), "GOOGLE")
  assert.deepEqual([...values.values()], ["GOOGLE"])
  assert.equal(createAcquisitionChannel("", storage).read(true), "GOOGLE")
  assert.equal(createAcquisitionChannel(meta, storage).read(true), "META")
  assert.deepEqual([...values.values()], ["META"])
  assert.equal(createAcquisitionChannel("?utm_source=unknown", storage).read(true), null)
  assert.equal(values.size, 0)
  const arrival = createAcquisitionChannel(google, storage)
  assert.equal(arrival.read(true), "GOOGLE")
  assert.equal(arrival.read(false), null)
  assert.equal(values.size, 0)
})
