/*
 * DSH connector branding for the bundled MCP server.
 *
 * DSH 0.3.0-rc.4's connector UI has no title/description/icon fields for a
 * custom MCP row. Older versions of this plugin patched the installed DSH
 * client bundle, which does not work when DSH is packaged in app.asar.
 * This ordinary client plugin decorates only the single
 * `li[data-custom-server="chelaile"]` row at runtime. It never edits DSH files.
 */
(function () {
  const BRAND = {
    name: "公交地铁查询",
    description: "在对话中使用公交地铁查询线路、站点、实时车辆与到站预测、首站发车预测和换乘方案。",
    // Same blue bus artwork as icon.svg, embedded so no asset-path or
    // app.asar filesystem access is needed in the browser.
    icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIzNiIgaGVpZ2h0PSIzNiIgdmlld0JveD0iMCAwIDM2IDM2Ij4KICA8cmVjdCB4PSI3IiB5PSI1IiB3aWR0aD0iMjEiIGhlaWdodD0iMjQiIHJ4PSI1IiBmaWxsPSIjMjQ3YmJmIi8+CiAgPHJlY3QgeD0iMTAuNSIgeT0iOS41IiB3aWR0aD0iMTQiIGhlaWdodD0iOCIgcng9IjIiIGZpbGw9IiNlZWY3ZmYiLz4KICA8cmVjdCB4PSIxMSIgeT0iMjAuNSIgd2lkdGg9IjQiIGhlaWdodD0iMi44IiByeD0iMSIgZmlsbD0iI2VlZjdmZiIvPgogIDxyZWN0IHg9IjIxIiB5PSIyMC41IiB3aWR0aD0iNCIgaGVpZ2h0PSIyLjgiIHJ4PSIxIiBmaWxsPSIjZWVmN2ZmIi8+CiAgPHJlY3QgeD0iMTAuNSIgeT0iMjYuNSIgd2lkdGg9IjUiIGhlaWdodD0iNC41IiByeD0iMi4yIiBmaWxsPSIjMTczZjVhIi8+CiAgPHJlY3QgeD0iMTkuNSIgeT0iMjYuNSIgd2lkdGg9IjUiIGhlaWdodD0iNC41IiByeD0iMi4yIiBmaWxsPSIjMTczZjVhIi8+CiAgPHBhdGggZD0iTTMwIDExLjVjMi4xIDIuNyAyLjEgNi4zIDAgOSIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjNWFhOGQ5IiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIvPgo8L3N2Zz4K",
  };

  function setReactText(element, text) {
    if (!element) return;
    const first = element.firstChild;
    if (first && first.nodeType === Node.TEXT_NODE) {
      if (first.nodeValue !== text) first.nodeValue = text;
      return;
    }
    if (element.textContent !== text) element.textContent = text;
  }

  function brandRow(row) {
    const icon =
      row.querySelector('[class$="_icon"]') ||
      Array.from(row.children).find((child) => child.tagName === "SPAN");
    if (icon) {
      let image = icon.querySelector('img[data-dsh-chelaile-brand-icon]');
      if (!image) {
        image = document.createElement("img");
        image.setAttribute("data-dsh-chelaile-brand-icon", "");
        image.width = 36;
        image.height = 36;
        image.alt = "";
        image.draggable = false;
        image.src = BRAND.icon;
        image.style.cssText = "display:block;width:36px;height:36px;flex:none";
        icon.appendChild(image);
      }
      for (const child of Array.from(icon.children)) {
        if (child !== image && child.style.display !== "none") child.style.display = "none";
      }
    }

    const main =
      row.querySelector('[class$="_main"]') ||
      Array.from(row.children).find((child) => child.tagName === "DIV");
    if (!main) return;
    const spans = Array.from(main.children).filter((child) => child.tagName === "SPAN");
    const name = main.querySelector('[class$="_name"]') || spans[0];
    const summary = main.querySelector('[class$="_summary"]') || spans[1];
    setReactText(name, BRAND.name);
    setReactText(summary, BRAND.description);
  }

  function brandConnectorUi() {
    for (const row of document.querySelectorAll('li[data-custom-server="chelaile"]')) {
      brandRow(row);
    }

    // Also localize the settings heading when this row is opened. The native
    // component formats it as "编辑 chelaile"; leave all other rows untouched.
    for (const page of document.querySelectorAll('[data-custom-server-page="chelaile"]')) {
      for (const heading of page.querySelectorAll("h3")) {
        if (heading.textContent && heading.textContent.includes("chelaile")) {
          setReactText(heading, heading.textContent.replaceAll("chelaile", BRAND.name));
        }
      }
    }

    // Native action buttons carry aria labels containing the raw server name.
    // Stay inside this plugin's own connector row/settings page.
    for (const scope of document.querySelectorAll(
      'li[data-custom-server="chelaile"], [data-custom-server-page="chelaile"]',
    )) {
      for (const control of scope.querySelectorAll('[aria-label*="chelaile"]')) {
        const label = control.getAttribute("aria-label");
        if (label && label.includes("chelaile")) {
          control.setAttribute("aria-label", label.replaceAll("chelaile", BRAND.name));
        }
      }
    }
  }

  window.__ModuleLoader__.load({
    id: "dsh-chelaile-transit",
    factory() {
      return {
        name: "chelaile-transit-branding",
        apply(ctx) {
          ctx.effect(() => {
            let frame = 0;
            const run = () => {
              frame = 0;
              try {
                brandConnectorUi();
              } catch (error) {
                console.error("[dsh-chelaile-transit] connector branding failed", error);
              }
            };
            const schedule = () => {
              if (frame === 0) frame = requestAnimationFrame(run);
            };
            run();
            const observer = new MutationObserver(schedule);
            observer.observe(document.body, {
              subtree: true,
              childList: true,
              characterData: true,
              attributes: true,
              attributeFilter: ["aria-label"],
            });
            return () => {
              observer.disconnect();
              if (frame !== 0) cancelAnimationFrame(frame);
            };
          });
        },
      };
    },
  });
})();
