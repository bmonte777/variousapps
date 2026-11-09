<script lang="ts"></script>
<!-- Decorative ruler under the result, with the red cursor of the Slide Rule look. -->
<div class="rule" aria-hidden="true"><i></i></div>

<style>
  .rule {
    position: relative; height: 28px; margin-top: .4rem;
    background:
      repeating-linear-gradient(90deg, var(--ink) 0 1px, transparent 1px 48px) bottom / 100% 18px no-repeat,
      repeating-linear-gradient(90deg, var(--line) 0 1px, transparent 1px 9.6px) bottom / 100% 9px no-repeat;
  }
  i { position: absolute; left: 62%; top: 0; bottom: 0; width: 2px; background: var(--accent); }
</style>
