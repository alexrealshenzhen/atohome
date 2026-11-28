'use strict';

// Shared product, media and service data. Localized text lives in locales/.
window.SITE_CONFIG = {
  "brand": {
    "name": "atohome"
  },
  "newsletter": {
    "endpoint": "https://script.google.com/macros/s/AKfycbwGG7xN2KxuNpwe9cBiXy8McQezSDf6Movdsqjr2zckDyHrnbVcmXpAr7wyYNf5-j53/exec",
    "timeoutMs": 60000,
    "contactEmail": "info.atohome@gmail.com"
  },
  "format": {
    "currency": "USD"
  },
  "media": {
    "airHero": "assets/air-hero.webp",
    "allergySolution": "assets/allergy-solution.webp",
    "appHealth": "assets/app-health.webp",
    "appHome": "assets/app-home.webp",
    "appRecipe": "assets/app-recipe.webp",
    "atohomeLogoLight": "assets/atohome-logo-light.svg",
    "atohomeLogo": "assets/atohome-logo.svg",
    "blackFriday": "assets/black-friday.webp",
    "categoryAir": "assets/jh02.webp",
    "categoryFilter": "assets/category-filter.webp",
    "favicon": "assets/favicon.svg",
    "holidayHero": "assets/holiday-hero.webp",
    "holidayMobile": "assets/holiday-mobile.webp",
    "livingRoom": "assets/living-room.webp",
    "petHero": "assets/pet-hero.webp",
    "petSolution": "assets/pet-solution.webp",
    "saleBanner": "assets/sale-banner.webp",
    "sleepSolution": "assets/sleep-solution.webp",
    "techFilter": "assets/tech-filter.webp",
    "techQuiet": "assets/tech-quiet.webp",
    "techSmart": "assets/tech-smart.webp",
    "jh02": "assets/jh02.webp",
    "jh05": "assets/jh05.webp",
    "jh06": "assets/jh06.webp",
    "jh08": "assets/jh08.webp",
    "hairDryerRed": "assets/hair-dryer-red.webp",
    "hairDryerBlue": "assets/hair-dryer-blue.webp"
  },
  "featuredProducts": [
    "jh02",
    "jh05",
    "jh06",
    "jh08"
  ],
  "products": [
    {
      "id": "jh02",
      "category": "air",
      "image": "jh02",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh05",
      "category": "air",
      "image": "jh05",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh06",
      "category": "air",
      "image": "jh06",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh08",
      "category": "air",
      "image": "jh08",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hair-dryer-red",
      "category": "hair-dryer",
      "image": "hairDryerRed",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hair-dryer-blue",
      "category": "hair-dryer",
      "image": "hairDryerBlue",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    }
  ],
  "promotion": {
    "endsAt": "2026-12-01T00:00:00-08:00"
  },
  "technology": {
    "images": [
      {
        "image": "techFilter"
      },
      {
        "image": "techQuiet"
      },
      {
        "image": "techSmart"
      }
    ]
  },
  "links": {
    "cosori": "https://cosori.com/",
    "etekcity": "https://etekcity.com/",
    "vesync": "https://vesync.com/"
  },
  "categoryIds": [
    "air",
    "car-air",
    "hair-dryer",
    "filters"
  ],
  "defaultLanguage": "en",
  "inquiry": {
    "endpoint": "https://script.google.com/macros/s/AKfycbwGG7xN2KxuNpwe9cBiXy8McQezSDf6Movdsqjr2zckDyHrnbVcmXpAr7wyYNf5-j53/exec",
    "timeoutMs": 60000
  }
};

// Both forms use the same deployed Google Apps Script endpoint.
window.SITE_CONFIG.inquiry.endpoint = window.SITE_CONFIG.newsletter.endpoint;
