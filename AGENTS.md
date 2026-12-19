# KartLab source changes

- Keep each application source file at or below 300 lines, including TypeScript, TSX, JavaScript, and CSS. Generated files, lockfiles, third-party code, and fixture data are outside this source limit.
- A legacy source file that is already longer than 300 lines may stay temporarily, but a change must not make it longer. Reduce it by extracting cohesive components, hooks, and model operations into files of 300 lines or fewer.
- Keep the existing FSD dependency direction. Put reusable domain logic in its owning slice and keep page/widget files focused on composition. Do not satisfy the budget by minifying, packing unrelated logic together, or moving an oversized file intact.
- Keep existing project data and user-facing behavior intact during structural refactors.
