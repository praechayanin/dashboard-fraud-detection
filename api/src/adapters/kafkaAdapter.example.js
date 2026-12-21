/**
 * ตัวอย่าง Adapter สำหรับเชื่อมต่อ Kafka Alert Topic เข้าสู่ Node.js Dashboard API
 * ทีมที่ทำ Kafka/Model สามารถนำไฟล์นี้ไปปรับใช้กับ kafkajs ได้ทันที
 *
 * ตัวอย่างการใช้งานจริง:
 *   npm install kafkajs
 *   แก้ KAFKA_BROKERS และ KAFKA_ALERT_TOPIC แล้วเรียก startKafkaConsumer() ใน server.js
 */

export async function startKafkaConsumerExample({
  brokers = ["localhost:9092"],
  topic = "baac-fraud-alerts",
  apiIngestUrl = "http://localhost:4000/api/ingest",
} = {}) {
  console.log(`[KafkaAdapter] Template ready for brokers=${brokers.join(",")} topic=${topic}`);
  console.log(`[KafkaAdapter] Forward parsed alert payloads to POST ${apiIngestUrl}`);

  // Example message handler:
  // await consumer.run({
  //   eachMessage: async ({ message }) => {
  //     const alert = JSON.parse(message.value.toString());
  //     await fetch(apiIngestUrl, {
  //       method: "POST",
  //       headers: { "Content-Type": "application/json" },
  //       body: JSON.stringify(alert),
  //     });
  //   },
  // });
}
