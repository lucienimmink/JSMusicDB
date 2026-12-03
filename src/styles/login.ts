import { css } from 'lit';

export default css`
  .container {
    display: block;
  }
  .header {
    top: 50px;
  }
  .login {
    background: var(--background);
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 100;
  }
  .alert {
    color: var(--error-color);
    background: rgb(from var(--error-bg) r g b / 15%);
    border-radius: var(--radius-large);
    padding: 0.5rem 1rem;
    margin: 50px 1rem -50px;
  }
  form {
    margin-top: 50px;
  }
  .row {
    display: flex;
    flex-direction: column;
    align-items: left;
    padding: 0.5rem 0;
    margin: 0 1rem;
    &.buttons {
      flex-direction: row;
      align-items: center;
    }
  }
  label {
    margin-bottom: 0.25rem;
    cursor: pointer;
  }
  @media (min-width: 768px) {
    .container {
      max-width: 500px;
    }
  }
`;
