import { test, expect } from "@playwright/test";

test("the whole recording loads without autoplay and desktop renders cleanly", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "소리가 남긴 모양." }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).duration),
    )
    .toBeGreaterThan(279);
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).paused),
  ).toBe(true);
  await expect(page.getByText("4:39", { exact: true })).toBeVisible();
  await expect(page.getByText("음높이 분석 중")).toHaveCount(0);
  expect(
    await page
      .locator(".art-panel img")
      .evaluate((i) => (i as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "/tmp/orbit-desktop.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("play, seek, mute, repeat, ending and restart operate on the real audio", async ({
  page,
}) => {
  await page.goto("/");
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).readyState),
    )
    .toBeGreaterThanOrEqual(2);
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "일시 정지", exact: true }),
  ).toBeVisible();
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThan(0.7);
  await page
    .getByRole("slider", { name: "재생 위치", exact: true })
    .fill("120");
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThanOrEqual(120);
  await page.getByRole("button", { name: "일시 정지", exact: true }).click();
  await page.getByRole("button", { name: "10초 앞으로", exact: true }).click();
  expect(
    await page
      .locator("audio")
      .evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBeGreaterThanOrEqual(130);
  await page.getByRole("slider", { name: "음량", exact: true }).fill("0.23");
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).volume),
  ).toBe(0.23);
  await page.getByRole("button", { name: "음소거", exact: true }).click();
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).volume),
  ).toBe(0);
  await page.getByRole("button", { name: "반복 재생", exact: true }).click();
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).loop),
  ).toBe(true);
  await page.getByRole("button", { name: "반복 재생", exact: true }).click();
  await page.locator("audio").evaluate((a) => {
    const audio = a as HTMLAudioElement;
    audio.currentTime = audio.duration - 0.2;
  });
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).ended),
    )
    .toBe(true);
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeLessThan(3);
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).volume),
  ).toBe(0);
  await page.screenshot({ path: "/tmp/orbit-playing.png", fullPage: true });
});

test("visual controls and mobile layout work with reduced motion", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.getByRole("button", { name: "Wave", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Wave", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Bloom", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Bloom", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "타임라인 축소" }).click();
  await expect(page.getByText("20s", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "시각화 설정" }).click();
  await page.getByRole("slider", { name: /반응 강도/ }).fill("1.7");
  await expect(page.getByText("170%", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "픽셀 움직임 줄이기" }).click();
  await page.getByRole("button", { name: "설정 닫기" }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: "/tmp/orbit-mobile.png", fullPage: true });
});

function testWav(frequency = 440) {
  const rate = 22050,
    length = rate * 3,
    buffer = Buffer.alloc(44 + length * 2);
  buffer.write("RIFF");
  buffer.writeUInt32LE(buffer.length - 8, 4);
  buffer.write("WAVEfmt ", 8);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(rate, 24);
  buffer.writeUInt32LE(rate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(length * 2, 40);
  for (let i = 0; i < length; i++)
    buffer.writeInt16LE(
      Math.round(Math.sin((2 * Math.PI * frequency * i) / rate) * 8000),
      44 + i * 2,
    );
  return buffer;
}

test("a seek made before metadata arrives is retained", async ({ page }) => {
  await page.route("**/audio/king-gnu-hakujitsu.mp3", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1600));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await expect(page.getByText(/음높이 분석 중/)).toHaveCount(0);
  expect(
    await page
      .locator("audio")
      .evaluate((a) => (a as HTMLAudioElement).readyState),
  ).toBe(0);
  await page.getByRole("slider", { name: "재생 위치", exact: true }).fill("90");
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).readyState),
    )
    .toBeGreaterThanOrEqual(1);
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBe(90);
});

test("restoring and importing again cannot reuse a stale analysis generation", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = AudioContext.prototype.decodeAudioData;
    let calls = 0;
    AudioContext.prototype.decodeAudioData = function (data) {
      const first = ++calls === 1;
      return original
        .call(this, data)
        .then((buffer) =>
          first
            ? new Promise<AudioBuffer>((resolve) =>
                setTimeout(() => resolve(buffer), 1800),
              )
            : buffer,
        );
    };
  });
  await page.goto("/");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "slow-A440.wav",
      mimeType: "audio/wav",
      buffer: testWav(),
    });
  await page.getByRole("button", { name: "시각화 설정" }).click();
  await page.getByRole("button", { name: "기본 음원으로 돌아가기" }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "current-C523.wav",
      mimeType: "audio/wav",
      buffer: testWav(523.25),
    });
  await expect(page.getByText(/음높이 분석 중/)).toHaveCount(0);
  await page.waitForTimeout(100);
  const current = await page
    .locator(".piano-body canvas")
    .evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  await page.waitForTimeout(2100);
  const afterStaleDecode = await page
    .locator(".piano-body canvas")
    .evaluate((c) => (c as HTMLCanvasElement).toDataURL());
  expect(afterStaleDecode === current).toBe(true);
  await expect(page.locator(".track-name")).toContainText("current-C523");
});

test("the transport stays visible on a phone before and after scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const assertVisible = async () => {
    const box = await page.locator(".transport").boundingBox();
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.y + box!.height).toBeLessThanOrEqual(844);
  };
  await assertVisible();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await assertVisible();
});

test("the seek track remains visible when pitch analysis cannot load", async ({
  page,
}) => {
  await page.route("**/audio/hakujitsu-analysis.json", (route) =>
    route.fulfill({ status: 404, body: "missing" }),
  );
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText(
    "분석 데이터를 읽지 못했습니다",
  );
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).duration),
    )
    .toBeGreaterThan(279);
  await expect
    .poll(() =>
      page.locator(".waveform").evaluate((c) => {
        const canvas = c as HTMLCanvasElement;
        return canvas
          .getContext("2d")!
          .getImageData(0, 0, canvas.width, canvas.height)
          .data.some((value, index) => index % 4 === 3 && value > 0);
      }),
    )
    .toBe(true);
  await page.getByRole("slider", { name: "재생 위치", exact: true }).fill("42");
  expect(
    await page
      .locator("audio")
      .evaluate((a) => (a as HTMLAudioElement).currentTime),
  ).toBe(42);
});

test("M and arrow shortcuts still work after clicking the play button", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await page.keyboard.press("ArrowRight");
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThanOrEqual(10);
  await page.keyboard.press("m");
  expect(
    await page.locator("audio").evaluate((a) => (a as HTMLAudioElement).volume),
  ).toBe(0);
  await page.keyboard.press("Space");
  await expect(
    page.getByRole("button", { name: "재생", exact: true }),
  ).toBeVisible();
});

test("high estimated pitches are drawn and imported mono audio is identified correctly", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name: "A6-mono.wav",
      mimeType: "audio/wav",
      buffer: testWav(1760),
    });
  await expect(page.getByText(/음높이 분석 중/)).toHaveCount(0);
  await expect
    .poll(() =>
      page.locator(".piano-body canvas").evaluate((c) => {
        const canvas = c as HTMLCanvasElement;
        const ratio = canvas.width / canvas.getBoundingClientRect().width;
        const playX = 38 + 0.23 * (canvas.getBoundingClientRect().width - 52);
        const pixels = canvas
          .getContext("2d")!
          .getImageData(
            Math.floor((playX + 10) * ratio),
            Math.floor(25 * ratio),
            Math.floor(60 * ratio),
            Math.floor(22 * ratio),
          ).data;
        let notes = 0;
        for (let i = 0; i < pixels.length; i += 4)
          if (pixels[i + 2] - pixels[i] > 25 && pixels[i + 3] > 0) notes++;
        return notes;
      }),
    )
    .toBeGreaterThan(10);
  await expect(page.locator(".stage-bottomline")).toContainText("MONO");
});

test("spectrum labels match logarithmic frequency coordinates and the decibel floor", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const original = CanvasRenderingContext2D.prototype.fillText;
    const labels: Record<string, number> = {};
    (window as unknown as { spectrumLabels: typeof labels }).spectrumLabels =
      labels;
    CanvasRenderingContext2D.prototype.fillText = function (
      text,
      x,
      y,
      maxWidth,
    ) {
      if (this.canvas.classList.contains("spectrum-canvas")) labels[text] = x;
      if (maxWidth === undefined) return original.call(this, text, x, y);
      return original.call(this, text, x, y, maxWidth);
    };
  });
  await page.goto("/");
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(
          (window as unknown as { spectrumLabels: Record<string, number> })
            .spectrumLabels,
        ),
      ),
    )
    .toContain("−100");
  const labelX = await page.evaluate(
    () =>
      (window as unknown as { spectrumLabels: Record<string, number> })
        .spectrumLabels["2k"],
  );
  const width = await page
    .locator(".spectrum-canvas")
    .evaluate((c) => c.getBoundingClientRect().width);
  const expected =
    30 + ((width - 42) * Math.log2(2000 / 32)) / Math.log2(20000 / 32) - 4;
  expect(Math.abs(labelX - expected)).toBeLessThan(0.2);
});

test("local import analyzes actual samples, rejects unsupported files and restores the original", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("input[type=file]").setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not audio"),
  });
  await expect(page.getByRole("alert")).toContainText("오디오 파일을 선택");
  await page.locator("input[type=file]").setInputFiles({
    name: "A440-test.wav",
    mimeType: "audio/wav",
    buffer: testWav(),
  });
  await expect(page.locator(".track-name")).toContainText("A440-test");
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).duration),
    )
    .toBe(3);
  await expect(page.getByText(/음높이 분석 중/)).toHaveCount(0);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await page.getByRole("button", { name: "재생", exact: true }).click();
  await expect
    .poll(() =>
      page
        .locator("audio")
        .evaluate((a) => (a as HTMLAudioElement).currentTime),
    )
    .toBeGreaterThan(0.2);
  await page.locator("input[type=file]").setInputFiles({
    name: "C523-test.wav",
    mimeType: "audio/wav",
    buffer: testWav(523.25),
  });
  await expect(page.locator(".track-name")).toContainText("C523-test");
  await expect(page.getByText(/음높이 분석 중/)).toHaveCount(0);
  await page.getByRole("button", { name: "시각화 설정" }).click();
  await page.getByRole("button", { name: "기본 음원으로 돌아가기" }).click();
  await expect(page.locator(".track-name")).toContainText("白日");
  await expect
    .poll(() =>
      page.locator("audio").evaluate((a) => (a as HTMLAudioElement).duration),
    )
    .toBeGreaterThan(279);
});
