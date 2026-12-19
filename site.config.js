'use strict';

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
  "geo": {
    "robots": {
      "disallowAdmin": true,
      "disallowPaths": [
        "/google-apps-script/",
        "/tests/",
        "/artifacts/",
        "/.birdview/",
        "/.github/"
      ],
      "sitemapUrl": "https://atohome.cn/sitemap.xml"
    },
    "metadata": {
      "canonical": true,
      "alternates": true
    },
    "structuredData": {
      "organization": true,
      "organizationDetails": true,
      "product": true,
      "article": true,
      "faq": true,
      "breadcrumbs": true
    },
    "sitemap": {
      "includeCollections": true,
      "includeProducts": true,
      "includeStories": true
    },
    "llms": {
      "enabled": true,
      "summary": "atohome (Shenzhen XTS Technology Co.,Ltd.) is an OEM & ODM manufacturer in Shenzhen, China producing room air purifiers, pet air purifiers, car air purifiers, hair dryers, and HEPA replacement filters."
    },
    "stories": []
  },
  "media": {
    "airHero": "assets/air-hero.webp",
    "allergySolution": "assets/allergy-solution.webp",
    "atohomeLogoLight": "assets/atohome-logo-light.svg",
    "atohomeLogo": "assets/atohome-logo.svg",
    "blackFriday": "assets/black-friday.webp",
    "categoryAir": "assets/jh06-pro.webp",
    "categoryPetAir": "assets/h13-pet-air.webp",
    "categoryCarAir": "assets/cp06.webp",
    "categoryHairDryer": "assets/hd-9901.webp",
    "categoryFilter": "assets/filter-h13.webp",
    "favicon": "assets/favicon.svg",
    "faviconPng": "assets/favicon-96.png",
    "appleTouchIcon": "assets/apple-touch-icon.png",
    "heroLifestyle": "assets/hero-lifestyle.webp",
    "holidayHero": "assets/holiday-hero.webp",
    "holidayMobile": "assets/holiday-mobile.webp",
    "livingRoom": "assets/living-room.webp",
    "petHero": "assets/pet-hero.webp",
    "petSolution": "assets/pet-solution.webp",
    "sleepSolution": "assets/sleep-solution.webp",
    "jh02": "assets/jh02.webp",
    "jh05": "assets/jh05.webp",
    "jh06": "assets/jh06.webp",
    "jh08": "assets/jh08.webp",
    "jh01": "assets/jh01.webp",
    "jh06Pro": "assets/jh06-pro.webp",
    "jh12": "assets/jh12.webp",
    "jh16": "assets/jh16.webp",
    "jh18": "assets/jh18.webp",
    "jh18Detail01": "assets/jh18/detail-01-lifestyle.webp",
    "jh18Detail02": "assets/jh18/detail-02-structure.webp",
    "jh18Detail03": "assets/jh18/detail-03-filtration.webp",
    "jh18Detail04": "assets/jh18/detail-04-uv-light.webp",
    "jh18Detail05": "assets/jh18/detail-05-airflow.webp",
    "jh18Detail06": "assets/jh18/detail-06-display.webp",
    "jh18Detail07": "assets/jh18/detail-07-controls.webp",
    "jh18Detail08": "assets/jh18/detail-08-tuya-app.webp",
    "airSterilizer": "assets/air-sterilizer.webp",
    "hd8820": "assets/hd-8820.webp",
    "hd8821": "assets/hd-8821.webp",
    "hd8822": "assets/hd-8822.webp",
    "hd8801": "assets/hd-8801.webp",
    "hd9901": "assets/hd-9901.webp",
    "h13PetAir": "assets/h13-pet-air.webp",
    "jh15PetAir": "assets/jh15-pet-air.webp",
    "jh15Detail01": "assets/jh15/detail-01-overview.webp",
    "jh15Detail02": "assets/jh15/detail-02-controls.webp",
    "jh15Detail03": "assets/jh15/detail-03-front.webp",
    "cp06": "assets/cp06.webp",
    "cp05": "assets/cp05.webp",
    "filterH13": "assets/filter-h13.webp",
    "filterLevoit": "assets/filter-levoit.webp",
    "factoryPhoto01": "assets/factory-01.webp",
    "factoryPhoto02": "assets/factory-02.webp",
    "factoryPhoto03": "assets/factory-03.webp",
    "factoryPhoto04": "assets/factory-04.webp",
    "factoryPhoto05": "assets/factory-05.webp",
    "factoryPhoto06": "assets/factory-06.webp",
    "factoryPhoto07": "assets/factory-07.webp",
    "factoryPhoto08": "assets/factory-08.webp",
    "factoryPhoto09": "assets/factory-09.webp",
    "factoryVideo01": "assets/factory-video-01.mp4",
    "factoryVideo02": "assets/factory-video-02.mp4",
    "factoryVideo03": "assets/factory-video-03.mp4",
    "factoryVideo04": "assets/factory-video-04.mp4",
    "factoryVideo05": "assets/factory-video-05.mp4",
    "factoryVideo06": "assets/factory-video-06.mp4",
    "factoryVideo01Poster": "assets/factory-video-01-poster.webp",
    "factoryVideo02Poster": "assets/factory-video-02-poster.webp",
    "factoryVideo03Poster": "assets/factory-video-03-poster.webp",
    "factoryVideo04Poster": "assets/factory-video-04-poster.webp",
    "factoryVideo05Poster": "assets/factory-video-05-poster.webp",
    "factoryVideo06Poster": "assets/factory-video-06-poster.webp"
  },
  "featuredProducts": [
    "jh02",
    "jh05",
    "jh06",
    "jh08"
  ],
  "factoryGallery": {
    "photos": [
      {
        "image": "factoryPhoto01"
      },
      {
        "image": "factoryPhoto02"
      },
      {
        "image": "factoryPhoto03"
      },
      {
        "image": "factoryPhoto04"
      },
      {
        "image": "factoryPhoto05"
      },
      {
        "image": "factoryPhoto06"
      },
      {
        "image": "factoryPhoto07"
      },
      {
        "image": "factoryPhoto08"
      },
      {
        "image": "factoryPhoto09"
      }
    ],
    "videos": [
      {
        "video": "factoryVideo01",
        "poster": "factoryVideo01Poster"
      },
      {
        "video": "factoryVideo02",
        "poster": "factoryVideo02Poster"
      },
      {
        "video": "factoryVideo03",
        "poster": "factoryVideo03Poster"
      },
      {
        "video": "factoryVideo04",
        "poster": "factoryVideo04Poster"
      },
      {
        "video": "factoryVideo05",
        "poster": "factoryVideo05Poster"
      },
      {
        "video": "factoryVideo06",
        "poster": "factoryVideo06Poster"
      }
    ]
  },
  "products": [
    {
      "id": "jh01",
      "category": "air",
      "image": "jh01",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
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
      "id": "jh06-pro",
      "category": "air",
      "image": "jh06Pro",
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
      "id": "jh12",
      "category": "air",
      "image": "jh12",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh16",
      "category": "air",
      "image": "jh16",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh18",
      "category": "air",
      "image": "jh18",
      "detailImages": [
        "jh18Detail01",
        "jh18Detail02",
        "jh18Detail03",
        "jh18Detail04",
        "jh18Detail05",
        "jh18Detail06",
        "jh18Detail07",
        "jh18Detail08"
      ],
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "air-sterilizer",
      "category": "air",
      "image": "airSterilizer",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hd-8820",
      "category": "hair-dryer",
      "image": "hd8820",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hd-8821",
      "category": "hair-dryer",
      "image": "hd8821",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hd-8822",
      "category": "hair-dryer",
      "image": "hd8822",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hd-8801",
      "category": "hair-dryer",
      "image": "hd8801",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "hd-9901",
      "category": "hair-dryer",
      "image": "hd9901",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "h13-pet-air-purifier",
      "category": "pet-air",
      "image": "h13PetAir",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "jh15-pet-air-purifier",
      "category": "pet-air",
      "image": "jh15PetAir",
      "detailImages": [
        "jh15Detail01",
        "jh15Detail02",
        "jh15Detail03"
      ],
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "cp06",
      "category": "car-air",
      "image": "cp06",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "cp05",
      "category": "car-air",
      "image": "cp05",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "filter-h13",
      "category": "filters",
      "image": "filterH13",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    },
    {
      "id": "filter-levoit",
      "category": "filters",
      "image": "filterLevoit",
      "price": null,
      "regular": null,
      "rating": null,
      "reviews": null
    }
  ],
  "categoryIds": [
    "air",
    "pet-air",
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

window.SITE_CONFIG.inquiry.endpoint = window.SITE_CONFIG.newsletter.endpoint;
