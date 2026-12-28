const clientId =
  "211687930487-rref41b8uq8tqkioht6dkuq931d0t52b.apps.googleusercontent.com";
declare const google: any;
export async function loadGoogle() {
  if (!("google" in window))
    await new Promise<void>((ok, fail) => {
      const s = document.createElement("script");
      s.src = "https://accounts.google.com/gsi/client";
      s.onload = () => ok();
      s.onerror = fail;
      document.head.append(s);
    });
}
export async function authorize(account?: string) {
  const token = await new Promise<string>((ok, fail) =>
    google.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        scope:
          "openid email profile" +
          (account ? " https://www.googleapis.com/auth/drive.appdata" : ""),
        include_granted_scopes: false,
        login_hint: account,
        prompt: account ? "" : "select_account",
        callback: (r: any) => (r.access_token ? ok(r.access_token) : fail(r)),
        error_callback: fail,
      })
      .requestAccessToken(),
  );
  const response = await fetch(
    "https://openidconnect.googleapis.com/v1/userinfo",
    { headers: { Authorization: "Bearer " + token } },
  );
  if (!response.ok) throw Error();
  const profile: { sub: string; name: string; email: string } =
    await response.json();
  if (!profile.sub || (account && profile.sub !== account)) throw Error();
  return { profile, token };
}
export async function connect(account: string) {
  const { token } = await authorize(account);
  async function call(path: string, method = "GET", body?: unknown) {
    const r = await fetch("https://www.googleapis.com/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (!r.ok) throw Error();
    return r.json();
  }
  const base = "drive/v3/files";
  let id = (
    await call(
      base +
        "?spaces=appDataFolder&q=" +
        encodeURIComponent("name='skillpath.json' and trashed=false"),
    )
  ).files[0]?.id;
  return {
    read: () => (id ? call(base + "/" + id + "?alt=media") : null),
    write: async (data: unknown) => {
      if (!id)
        id = (
          await call(base, "POST", {
            name: "skillpath.json",
            parents: ["appDataFolder"],
          })
        ).id;
      await call(
        "upload/" + base + "/" + id + "?uploadType=media",
        "PATCH",
        data,
      );
    },
  };
}
