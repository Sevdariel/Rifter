/** Static, dependency-free reviewer sign-in page served by the API in private staging. */
export function stagingReviewerPage(invalidCode: boolean): string {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex,nofollow">
    <title>Rifter staging review access</title>
  </head>
  <body>
    <main>
      <h1>Rifter staging review access</h1>
      <p>Enter the reviewer access code supplied with this private demonstration.</p>
      ${invalidCode ? '<p role="alert">The reviewer code is invalid or expired.</p>' : ""}
      <form method="post" action="/auth/staging/reviewer">
        <label for="code">Reviewer access code</label>
        <input id="code" name="code" type="password" required minlength="32" maxlength="128" autocomplete="off">
        <button type="submit">Open staging demo</button>
      </form>
    </main>
  </body>
</html>
`;
}
