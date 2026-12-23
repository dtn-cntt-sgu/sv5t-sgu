import { expect, test } from "@playwright/test";

test("recovery reports rejected requests and clears stale results", async ({
  page,
}) => {
  let status = 500;
  await page.route(
    "https://supabase.invalid/auth/v1/recover**",
    async (route) => {
      const url = new URL(route.request().url());
      expect(url.searchParams.get("redirect_to")).toBe(
        "http://127.0.0.1:3100/auth/callback?next=/reset-password",
      );
      expect(route.request().postDataJSON().email).toBe("student@example.org");
      await route.fulfill({
        status,
        json: status === 200 ? {} : { msg: "private provider details" },
      });
    },
  );
  await page.goto("/forgot-password");
  await page.getByRole("textbox").fill("student@example.org");
  const submit = page.locator("form button");
  await submit.click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Không thể gửi",
  );
  await expect(page.locator(".form-message.success")).toHaveCount(0);
  status = 200;
  await submit.click();
  await expect(page.locator("form").getByRole("status")).toContainText(
    "Đã tiếp nhận",
  );
  status = 429;
  await submit.click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "quá nhiều",
  );
  await expect(page.locator(".form-message.success")).toHaveCount(0);
});

test("an invalid recovery callback offers a new link", async ({ page }) => {
  await page.goto("/auth/callback?next=/reset-password&error=access_denied");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Không thể xác minh",
  );
  await expect(
    page.getByRole("button", { name: "Gửi hướng dẫn" }),
  ).toBeVisible();
});

test("mobile recovery fits the screen and passwords can be revealed independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of ["/forgot-password", "/reset-password"]) {
    await page.goto(path);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(360);
    await expect(page.locator("form .button-full")).toBeInViewport();
  }
  await page.getByRole("button", { name: "Hiện mật khẩu mới" }).click();
  await expect(page.locator("#password")).toHaveAttribute("type", "text");
  await expect(page.locator("#confirmPassword")).toHaveAttribute(
    "type",
    "password",
  );
});
