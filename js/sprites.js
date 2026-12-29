/* Dhikr Farm — Custom Pastel Storybook Estate Asset Loader */
(function (global) {
  const P = "assets/processed/";
  const ASSET_PATHS = {
    terrain_dawn: `${P}terrain_dawn.jpg`,
    terrain_day: `${P}terrain_noon.jpg`,
    terrain_afternoon: `${P}terrain_afternoon.jpg`,
    terrain_sunset: `${P}terrain_sunset.jpg`,
    terrain_night: `${P}terrain_night.jpg`,
    terrainBase: `${P}terrain_noon.jpg`,
    crescent_moon: "assets/Crescent moon.svg",
    // Active transparent estate landmarks & props
    atlas_mosque: `${P}atlas_mosque.png`,
    atlas_cottage: `${P}atlas_cottage.png`,
    atlas_pavilion: `${P}atlas_pavilion.png`,
    atlas_bench: `${P}atlas_bench.png`,
    atlas_lamp: `${P}atlas_lamp.png`,
    atlas_grand_oak: `${P}atlas_grand_oak.png`,
    obj_pergola: `${P}obj_pergola.png`,
    // Active planting mode trees
    tree_palm: `${P}tree_palm.png`,
    tree_olive: `${P}tree_olive.png`,
    tree_pomegranate: `${P}tree_pomegranate.png`,
    tree_jasmine: `${P}tree_jasmine.png`,
    tree_cypress: `${P}tree_cypress.png`,
    tree_sunflower: `${P}tree_sunflower.png`,
    tree_golden: `${P}tree_golden.png`,

    // Unified high-res portraits & 4-direction x 4-frame animated Sister & Brother sprites!
    sister_portrait: `${P}sister_portrait.png`,
    brother_portrait: `${P}brother_portrait.png`,

    farmer_female_down_0: `${P}sister_down_0.png`,
    farmer_female_down_1: `${P}sister_down_1.png`,
    farmer_female_down_2: `${P}sister_down_2.png`,
    farmer_female_down_3: `${P}sister_down_3.png`,
    farmer_female_left_0: `${P}sister_left_0.png`,
    farmer_female_left_1: `${P}sister_left_1.png`,
    farmer_female_left_2: `${P}sister_left_2.png`,
    farmer_female_left_3: `${P}sister_left_3.png`,
    farmer_female_up_0: `${P}sister_up_0.png`,
    farmer_female_up_1: `${P}sister_up_1.png`,
    farmer_female_up_2: `${P}sister_up_2.png`,
    farmer_female_up_3: `${P}sister_up_3.png`,
    farmer_female_right_0: `${P}sister_right_0.png`,
    farmer_female_right_1: `${P}sister_right_1.png`,
    farmer_female_right_2: `${P}sister_right_2.png`,
    farmer_female_right_3: `${P}sister_right_3.png`,
    farmer_female_sit_1: `${P}sister_sit_1.png`,
    farmer_female_sit_dua: `${P}sister_sit_dua.png`,

    farmer_male_down_0: `${P}brother_down_0.png`,
    farmer_male_down_1: `${P}brother_down_1.png`,
    farmer_male_down_2: `${P}brother_down_2.png`,
    farmer_male_down_3: `${P}brother_down_3.png`,
    farmer_male_left_0: `${P}brother_left_0.png`,
    farmer_male_left_1: `${P}brother_left_1.png`,
    farmer_male_left_2: `${P}brother_left_2.png`,
    farmer_male_left_3: `${P}brother_left_3.png`,
    farmer_male_up_0: `${P}brother_up_0.png`,
    farmer_male_up_1: `${P}brother_up_1.png`,
    farmer_male_up_2: `${P}brother_up_2.png`,
    farmer_male_up_3: `${P}brother_up_3.png`,
    farmer_male_right_0: `${P}brother_right_0.png`,
    farmer_male_right_1: `${P}brother_right_1.png`,
    farmer_male_right_2: `${P}brother_right_2.png`,
    farmer_male_right_3: `${P}brother_right_3.png`,
    farmer_male_sit_1: `${P}brother_sit_1.png`,
    farmer_male_sit_dua: `${P}brother_sit_dua.png`,

    // Portrait preview aliases for Welcome picker & Dialogue card
    farmer_female_down: `${P}sister_portrait.png`,
    farmer_male_down: `${P}brother_portrait.png`
  };

  const images = {};
  const readyState = {};
  const byPath = {};

  function preloadAssets(onUpdate) {
    Object.entries(ASSET_PATHS).forEach(([key, path]) => {
      if (images[key]) return;
      let shared = byPath[path];
      if (!shared) {
        const img = new Image();
        shared = { img, ready: false, listeners: [] };
        img.onload = () => {
          shared.ready = true;
          shared.listeners.forEach((fn) => fn(img));
          shared.listeners.length = 0;
        };
        img.onerror = () => {
          shared.ready = false;
          shared.listeners.length = 0;
        };
        img.src = path;
        byPath[path] = shared;
      }
      images[key] = shared.img;
      readyState[key] = shared.ready;
      if (shared.ready) {
        if (onUpdate) onUpdate(key, shared.img);
      } else {
        shared.listeners.push((loadedImg) => {
          readyState[key] = true;
          if (onUpdate) onUpdate(key, loadedImg);
        });
      }
    });
  }

  function getImage(key) {
    return readyState[key] ? images[key] : null;
  }

  function getAssetPath(key) {
    return ASSET_PATHS[key] || ASSET_PATHS.tree_olive;
  }

  preloadAssets();

  global.DhikrAssets = {
    ASSET_PATHS,
    preloadAssets,
    getImage,
    getAssetPath
  };
})(window);
