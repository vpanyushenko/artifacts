<script lang="ts">
  import type { ChartCoverageKind } from "./chart.d.ts";

  type Props = { kind: ChartCoverageKind };

  let { kind }: Props = $props();
</script>

<svg
  viewBox="0 0 240 120"
  class="h-full w-auto max-w-full"
  fill="none"
  role="presentation"
  data-coverage-illustration={kind}
>
  {#if kind === "mapping"}
    <rect x="8" y="20" width="70" height="80" rx="8" class="fill-background-100 stroke-gray-400" />
    <rect
      x="162"
      y="20"
      width="70"
      height="80"
      rx="8"
      class="fill-background-100 stroke-gray-400"
    />
    <path
      d="M20 33H42M174 33H200"
      class="stroke-gray-500"
      stroke-width="3"
      stroke-linecap="round"
    />
    {#each [48, 84] as y (y)}
      <path
        d={`M20 ${y}H49M174 ${y}H216`}
        class="stroke-gray-400"
        stroke-width="3"
        stroke-linecap="round"
      />
      <path d={`M82 ${y}H158`} class="stroke-gray-400" stroke-dasharray="3 5" />
      <circle cx="78" cy={y} r="3" class="fill-background-100 stroke-gray-400" />
      <circle cx="162" cy={y} r="3" class="fill-background-100 stroke-gray-400" />
    {/each}
    <rect x="17" y="57" width="47" height="18" rx="4" class="fill-amber-100" />
    <path d="M24 66H49" class="stroke-amber-700" stroke-width="3" stroke-linecap="round" />
    <rect
      x="173"
      y="58"
      width="45"
      height="16"
      rx="4"
      class="stroke-amber-700"
      stroke-dasharray="3 3"
    />
    <g class="missing-connection">
      <path
        d="M82 66H110M130 66H158"
        class="stroke-amber-700"
        stroke-width="1.5"
        stroke-dasharray="3 4"
      />
      <circle
        cx="78"
        cy="66"
        r="3"
        class="fill-background-100 stroke-amber-700"
        stroke-width="1.5"
      />
      <circle
        cx="162"
        cy="66"
        r="3"
        class="fill-background-100 stroke-amber-700"
        stroke-width="1.5"
      />
    </g>
  {:else if kind === "hint"}
    <rect x="8" y="25" width="70" height="26" rx="6" class="fill-background-100 stroke-gray-400" />
    <rect x="8" y="71" width="70" height="26" rx="6" class="fill-background-100 stroke-gray-400" />
    <path
      d="M22 34L17 38L22 42M62 34L67 38L62 42M22 80L17 84L22 88M62 80L67 84L62 88"
      class="stroke-gray-600"
      stroke-linecap="round"
    />
    <path
      d="M78 38C102 38 101 61 116 61M78 84C102 84 101 61 116 61"
      class="stroke-gray-400"
      stroke-dasharray="3 4"
    />
    <circle r="3" class="choice first fill-amber-700" />
    <circle r="3" class="choice second fill-amber-700" />
    <circle cx="130" cy="61" r="13" class="fill-amber-100 stroke-amber-700" />
    <path
      d="M127 57C127 53 134 53 134 57C134 60 130 60 130 63M130 67V67.1"
      class="stroke-amber-900"
      stroke-width="2"
      stroke-linecap="round"
    />
    <path d="M144 61H169" class="stroke-gray-400" stroke-dasharray="3 4" />
    <rect
      x="170"
      y="40"
      width="60"
      height="42"
      rx="6"
      class="fill-background-100 stroke-gray-400"
    />
    <path
      d="M181 53H211M181 61H219M181 69H204"
      class="stroke-gray-400"
      stroke-width="3"
      stroke-linecap="round"
    />
  {:else if kind === "time"}
    <rect x="15" y="15" width="49" height="32" rx="6" class="fill-background-100 stroke-gray-400" />
    <rect x="21" y="20" width="49" height="32" rx="6" class="fill-background-100 stroke-gray-400" />
    <path d="M31 30H47M31 39H52" class="stroke-gray-400" stroke-width="3" stroke-linecap="round" />
    <path d="M77 36H99" class="stroke-gray-400" stroke-dasharray="3 4" />
    <circle
      cx="122"
      cy="36"
      r="21"
      class="fill-background-100 stroke-amber-700"
      stroke-width="1.5"
    />
    <path
      d="M122 23V36L131 41"
      class="clock-hand stroke-amber-800"
      stroke-width="2"
      stroke-linecap="round"
    />
    <path
      d="M102 56L59 80M122 60V80M142 56L185 80"
      class="stroke-gray-400"
      stroke-dasharray="2 5"
    />
    {#each [34, 98, 162] as x (x)}
      <rect {x} y="82" width="48" height="25" rx="4" class="fill-background-100 stroke-gray-400" />
      <path
        d={`M${x + 18} 91C${x + 18} 87 ${x + 26} 87 ${x + 26} 91C${x + 26} 94 ${x + 22} 94 ${x + 22} 96M${x + 22} 100V100.1`}
        class="stroke-amber-800"
        stroke-width="1.5"
        stroke-linecap="round"
      />
    {/each}
  {:else if kind === "recovery"}
    <rect x="12" y="28" width="45" height="50" rx="7" class="fill-background-100 stroke-gray-300" />
    <rect x="18" y="34" width="45" height="50" rx="7" class="fill-background-100 stroke-gray-400" />
    <path
      d="M28 46H46M28 55H53M28 64H42"
      class="stroke-gray-400"
      stroke-width="3"
      stroke-linecap="round"
    />
    <path d="M69 59H143" class="stroke-gray-400" stroke-dasharray="3 5" />
    <circle r="3" class="arriving-record fill-primary" fill-opacity="0.6" />
    <circle r="3" class="arriving-record following-record fill-primary" fill-opacity="0.6" />
    <rect
      x="147"
      y="22"
      width="82"
      height="73"
      rx="8"
      class="fill-background-100 stroke-gray-400"
    />
    <path d="M157 83H220M157 45H220M157 64H220" class="stroke-gray-300" />
    <rect x="204" y="31" width="13" height="52" rx="2" class="fill-primary" fill-opacity="0.1" />
    <rect
      x="162"
      y="61"
      width="11"
      height="22"
      rx="2"
      class="replacement-bar first-bar fill-primary"
      fill-opacity="0.3"
    />
    <rect
      x="183"
      y="47"
      width="11"
      height="36"
      rx="2"
      class="replacement-bar second-bar fill-primary"
      fill-opacity="0.5"
    />
    <rect
      x="205"
      y="32"
      width="11"
      height="51"
      rx="2"
      class="replacement-bar third-bar fill-primary"
      fill-opacity="0.6"
    />
    <path
      d="M205 42L216 31M205 52L216 41M205 62L216 51M205 72L216 61M205 82L216 71"
      class="stroke-primary"
      stroke-opacity="0.5"
    />
  {:else}
    <rect x="12" y="28" width="45" height="50" rx="7" class="fill-background-100 stroke-gray-300" />
    <rect x="18" y="34" width="45" height="50" rx="7" class="fill-background-100 stroke-gray-400" />
    <path
      d="M28 46H46M28 55H53M28 64H42"
      class="stroke-gray-400"
      stroke-width="3"
      stroke-linecap="round"
    />
    <path d="M65 59H98M132 59H158" class="stroke-gray-400" stroke-dasharray="3 5" />
    {#if kind === "excluded"}
      <circle cx="116" cy="59" r="15" class="fill-background-100 stroke-gray-500" />
      <path d="M108 59H124" class="stroke-gray-600" stroke-width="2" stroke-linecap="round" />
    {:else}
      <circle cx="116" cy="59" r="15" class="fill-background-100 stroke-gray-400" />
      {#if kind === "complete"}<path
          d="M108 59L114 64L124 53"
          class="stroke-primary"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      {:else}<path
          d="M116 50V59L122 63"
          class="stroke-gray-600"
          stroke-width="2"
          stroke-linecap="round"
        />{/if}
    {/if}
    <circle r="3" class={["packet fill-gray-600", { stopped: kind === "excluded" }]} />
    <rect
      x="160"
      y="22"
      width="69"
      height="73"
      rx="8"
      class="fill-background-100 stroke-gray-400"
    />
    <path d="M169 83H222M169 45H222M169 64H222" class="stroke-gray-300" />
    <rect x="174" y="61" width="9" height="22" rx="2" class="fill-primary" fill-opacity="0.3" />
    <rect x="190" y="43" width="9" height="40" rx="2" class="fill-primary" fill-opacity="0.6" />
    <rect
      x="206"
      y="32"
      width="9"
      height="51"
      rx="2"
      class={kind === "complete" || kind === "excluded"
        ? "fill-primary opacity-60"
        : "fill-gray-200"}
    />
    {#if kind !== "complete" && kind !== "excluded"}
      <path
        d="M207 40L214 33M207 50L214 43M207 60L214 53M207 70L214 63M207 80L214 73"
        class="stroke-gray-400"
      />
    {/if}
  {/if}
</svg>

<style>
  .packet {
    offset-path: path("M65 59H157");
    animation: travel 4s ease-in-out infinite;
  }
  .packet.stopped {
    offset-path: path("M65 59H93");
  }
  .choice {
    animation: travel 4s ease-in-out infinite;
  }
  .first {
    offset-path: path("M78 38C102 38 101 61 114 61");
  }
  .second {
    offset-path: path("M78 84C102 84 101 61 114 61");
    animation-delay: 1s;
  }
  .clock-hand {
    transform-origin: 122px 36px;
    animation: uncertain 4s ease-in-out infinite;
  }
  .missing-connection {
    animation: waiting 3.6s ease-in-out infinite;
  }
  .arriving-record {
    offset-path: path("M69 59H142");
    animation: travel 4.8s ease-in-out infinite;
  }
  .following-record {
    animation-delay: 1.2s;
  }
  .replacement-bar {
    transform-origin: 0 83px;
    animation: rebuilding 4.8s ease-in-out infinite;
  }
  .second-bar {
    animation-delay: 0.3s;
  }
  .third-bar {
    animation-delay: 0.6s;
  }
  @keyframes travel {
    0%,
    10% {
      offset-distance: 0%;
      opacity: 0;
    }
    20% {
      opacity: 1;
    }
    55%,
    82% {
      offset-distance: 100%;
      opacity: 1;
    }
    100% {
      offset-distance: 100%;
      opacity: 0;
    }
  }
  @keyframes uncertain {
    0%,
    100% {
      transform: rotate(-15deg);
    }
    50% {
      transform: rotate(15deg);
    }
  }
  @keyframes waiting {
    0%,
    100% {
      opacity: 0.45;
    }
    50% {
      opacity: 1;
    }
  }
  @keyframes rebuilding {
    0%,
    12%,
    100% {
      transform: scaleY(0.45);
    }
    45% {
      transform: scaleY(0.7);
    }
    70%,
    88% {
      transform: scaleY(1);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .packet,
    .choice,
    .clock-hand,
    .missing-connection,
    .arriving-record,
    .replacement-bar {
      animation: none;
    }
    .packet,
    .choice,
    .arriving-record {
      offset-distance: 100%;
    }
    .following-record {
      opacity: 0;
    }
  }
</style>
