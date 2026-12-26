module.exports = {
  content: ['./*.html', './*.js', './screens/*.js'],
  darkMode: "class",
  theme: {
    extend: {
      // Tek palet: değerler style.css'teki değişkenlerden gelir. Başka renk ekleme.
      "colors": {
              "ink": { "DEFAULT": "var(--label)", "2": "var(--label-2)", "3": "var(--label-3)" },
              "page": "var(--bg)",
              "card": "var(--card)",
              "track": "var(--track)",
              "fill": "var(--fill)",
              "sep": "var(--sep)",
              "blue": "var(--blue)",
              "green": "var(--green)",
              "purple": "var(--purple)",
              "red": "var(--red)",
              "amber": "var(--amber)"
      },
      "borderRadius": {
              "DEFAULT": "0.25rem",
              "lg": "0.5rem",
              "xl": "0.75rem",
              "full": "9999px",
              "card": "32px",
              "neo": "32px"
      },
      "spacing": {
              "element-gap": "1rem",
              "container-padding": "1.5rem",
              "grid-gutter": "1.5rem",
              "stack-gap": "1.5rem",
              "section-margin": "2rem"
      },
      "fontFamily": {
              "title-sm": ["Plus Jakarta Sans"],
              "headline-md": ["Plus Jakarta Sans"],
              "display-lg": ["Plus Jakarta Sans"],
              "label-sm": ["Plus Jakarta Sans"],
              "body-md": ["Plus Jakarta Sans"],
              "sans": ["'Plus Jakarta Sans'", "sans-serif"],
              "headline-sm": ["'Plus Jakarta Sans'", "sans-serif"],
              "label-md": ["'Plus Jakarta Sans'", "sans-serif"]
      },
      "fontSize": {
              "title-sm": ["14px", {"lineHeight": "1.5", "letterSpacing": "0.05em", "fontWeight": "600"}],
              "headline-md": ["20px", {"lineHeight": "1.3", "fontWeight": "700"}],
              "display-lg": ["24px", {"lineHeight": "1.2", "letterSpacing": "-0.02em", "fontWeight": "700"}],
              "label-sm": ["12px", {"lineHeight": "1.4", "fontWeight": "400"}],
              "body-md": ["16px", {"lineHeight": "1.5", "fontWeight": "500"}],
              "headline-sm": ["20px", { "lineHeight": "28px", "fontWeight": "600" }],
              "label-md": ["12px", { "lineHeight": "16px", "letterSpacing": "0.05em", "fontWeight": "600" }]
      },
      boxShadow: {
          "neumorphic": "var(--raised)",
          "neumorphic-inset": "none",
          "neo": "var(--raised)",
          "neo-inset": "none"
      }
    }
  },
  plugins: [
    require('@tailwindcss/forms'),
    require('@tailwindcss/container-queries'),
  ],
}
