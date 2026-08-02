<script setup lang="ts">
/**
 * Плитка метрики.
 *
 * `basis` описывает, по каким данным посчитано значение. Показывать метрику без
 * этого пояснения — значит нарушать §7.5: пользователь не сможет проверить вывод.
 */
defineProps<{
  title: string;
  value: string;
  basis?: string;
  /** Отмечает, что данных недостаточно для надёжного вывода (§7.4). */
  insufficient?: boolean;
}>();
</script>

<template>
  <a-card size="small">
    <a-statistic
      :title="title"
      :value="value"
      :value-style="insufficient ? { color: 'rgba(0,0,0,0.45)', fontSize: '18px' } : undefined"
    />
    <div v-if="basis" class="observa-basis">{{ basis }}</div>
  </a-card>
</template>
