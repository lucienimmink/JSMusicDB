import { css } from 'lit';

export default css`
  @keyframes slide-in {
    from {
      translate: 0 var(--slide-from);
      opacity: 0;
    }
  }
  @keyframes fade-in-a {
    from {
      opacity: 0;
    }
  }
  @keyframes fade-in-b {
    from {
      opacity: 0;
    }
  }
  .slide-in-up,
  .slide-in-down {
    animation: slide-in 0.2s ease;
  }
  .slide-in-up {
    --slide-from: 30px;
  }
  .slide-in-down {
    --slide-from: -30px;
  }
  .fade-in-a {
    animation: fade-in-a 1s ease;
  }
  .fade-in-b {
    animation: fade-in-b 1s ease;
  }
  @media (prefers-reduced-motion: reduce) {
    .slide-in-up,
    .slide-in-down,
    .fade-in-a,
    .fade-in-b {
      animation: none;
    }
  }
`;
