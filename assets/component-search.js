const search = document.querySelector(".component-search");
const input = search.querySelector("input");
const count = document.querySelector(".component-count-default");
const results = document.querySelector(".component-search-results");
const cards = [...document.querySelectorAll(".component-card")].map((card) => ({
  card,
  text: card.textContent.replace(/\s+/g, " ").toLocaleLowerCase(),
}));

function filterComponents() {
  const query = input.value.trim().replace(/\s+/g, " ").toLocaleLowerCase();
  let visible = 0;
  for (const { card, text } of cards) {
    card.hidden = !text.includes(query);
    if (!card.hidden) visible++;
  }
  count.hidden = query !== "";
  results.textContent = query
    ? `${visible} ${visible === 1 ? "component" : "components"} found`
    : "";
}

input.addEventListener("input", filterComponents);
filterComponents();
search.hidden = false;
