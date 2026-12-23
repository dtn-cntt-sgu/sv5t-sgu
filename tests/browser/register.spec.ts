import { expect, test } from "@playwright/test";

test("registration uses the reviewed email address for confirmation", async ({
  page,
}) => {
  await page.route("**/api/v1/public/faculties", (route) =>
    route.fulfill({
      json: {
        data: [
          {
            id: "it",
            code: "IT",
            name: "Công nghệ thông tin",
            majors: [{ id: "se", code: "SE", name: "Kỹ thuật phần mềm" }],
          },
        ],
      },
    }),
  );
  await page.route("**/api/v1/auth/register", (route) => {
    expect(route.request().postDataJSON().email).toBe("student@example.org");
    return route.fulfill({
      json: { data: { emailConfirmationRequired: true } },
    });
  });
  await page.goto("/register");
  const email = page.getByLabel("Email nhận liên kết xác thực");
  await email.fill("typo@example.org");
  await page.getByRole("button", { name: "Sửa", exact: true }).click();
  await expect(email).toBeFocused();
  await email.fill("student@example.org");
  await expect(page.locator(".signup-review")).toContainText(
    "student@example.org",
  );
  await page.locator("[name=mssv]").fill("3124410001");
  await page.locator("[name=fullName]").fill("Nguyễn Văn An");
  await page.locator("[name=facultyId]").selectOption({ index: 1 });
  await page.locator("[name=majorId]").selectOption({ index: 1 });
  await page.locator("[name=className]").fill("DCT1241");
  for (const name of ["password", "confirmPassword"])
    await page.locator("[name=" + name + "]").fill("DemoPassword123");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.locator(".signup-complete")).toContainText(
    "student@example.org",
  );
  await expect(page.locator("[aria-current=step]")).toContainText(
    "Xác thực email",
  );
});
