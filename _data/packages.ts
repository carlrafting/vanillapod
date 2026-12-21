const readVersion = (path: string) => {
  const manifest = JSON.parse(
    Deno.readTextFileSync(new URL(path, import.meta.url)),
  );
  return manifest.version;
};

export default {
  dom: readVersion("../dom/deno.json"),
  state: readVersion("../state/deno.json"),
  components: readVersion("../components/deno.json"),
};
