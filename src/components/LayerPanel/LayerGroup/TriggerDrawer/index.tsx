import React, { useEffect, useState } from 'react';
import { PlusOutlined, CloseOutlined } from '@ant-design/icons';
import { Button, Col, DatePicker, Drawer, Form, Input, Row, Select, Space, Typography, InputNumber, Card } from 'antd';
import { LayerType, TriggerCompType, TriggerFormProps } from '../../../../types';
import { optionsTriggerType, optionsCompare, TRIGGER_COMP_START_DURATION, optionsSubjectNoDuration, optionsSubjectDuration, SUBJECT_DURATION, SUBJECT_event, COMPARE_EQUAL, optionsCompareOnlyEqual, optionsEvent } from '../../../../utils/values';
import { getNumberUnit, getNumberStep } from '../../../../utils';
import AIChat from './AIChat';
import { buildRecommendation, loadRecommendationSummary, Recommendation, RecommendationSummary } from '../../../../utils/triggerRecommendation';

const { Text, Title, Paragraph } = Typography

interface TriggerDrawerProps {
  onClose: (values: TriggerFormProps | null) => void,
  isOpen: boolean,
  currentLayer: LayerType | null,
}

const triggerFormListName = "triggerCompList"
const triggerFormName = "triggerConfiguration"

function TriggerDrawer(props: TriggerDrawerProps) {
  const { onClose, isOpen, currentLayer } = props;
  const [form] = Form.useForm();
  const [isStartDuration, setIsStartDuration] = useState<any[]>([])
  // const subjectValue = Form.useWatch('subjectStart', form);
  const [subjectStartValue, setSubjectStartValue] = useState<string>("")
  const [subjectEndValue, setSubjectEndValue] = useState<string>("")
  const [summary, setSummary] = useState<RecommendationSummary | null>(null)
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null)

  useEffect(() => {
    loadRecommendationSummary().then(setSummary)
  }, [])

  function onTriggerTypeChange(fieldName: number, value: string) {
    if (value === TRIGGER_COMP_START_DURATION) {
      form.setFields([
        {
          name: [triggerFormListName, fieldName, 'subjectEnd'],
          value: SUBJECT_DURATION,
        },
        {
          name: [triggerFormListName, fieldName, 'compareEnd'],
          value: COMPARE_EQUAL,
        },
      ])
      setIsStartDuration(isStartDuration.map((v, index) => index === fieldName ? true : v))
    } else {
      form.setFields([
        {
          name: [triggerFormListName, fieldName, 'subjectEnd'],
          value: undefined,
        },
        {
          name: [triggerFormListName, fieldName, 'compareEnd'],
          value: undefined,
        },
      ])
      setIsStartDuration(isStartDuration.map((v, index) => index === fieldName ? false : v))
    }
  }

  const onFormFinish = (values: TriggerFormProps) => {
    onClose(values)
  };

  useEffect(() => {
    if (!currentLayer) return
    if (!currentLayer.triggerCompList && form) {
      form.resetFields()
    } else {
      form.setFieldsValue({ triggerCompList: currentLayer.triggerCompList })
    }
  }, [currentLayer])

  // Recommendation computed from the review annotations for this data.
  useEffect(() => {
    setRecommendation(buildRecommendation(currentLayer?.embeddedVis?.dataName, summary))
  }, [currentLayer?.embeddedVis?.dataName, summary])

  useEffect(() => {
    setSubjectEndValue(SUBJECT_DURATION)
  }, [...isStartDuration])

  function onAddTriggerFromAI(triggerComp: TriggerCompType | null) {
    if (!triggerComp || !currentLayer) return
    if (!currentLayer.triggerCompList) {
      form.setFieldsValue({ triggerCompList: [triggerComp] })
    } else {
      form.setFieldsValue({ triggerCompList: [...currentLayer.triggerCompList, triggerComp] })
    }
  }

  function onAddTriggerCompArrayFromAI(triggerComps: TriggerCompType[] | null) {
    if (!triggerComps || !currentLayer) return
    if (!currentLayer.triggerCompList) {
      form.setFieldsValue({ triggerCompList: triggerComps })
    } else {
      form.setFieldsValue({ triggerCompList: [...currentLayer.triggerCompList, ...triggerComps] })
    }
  }

  return (
    <Drawer
      maskClosable={false}
      title="Trigger Panel"
      width={400}
      onClose={() => onClose(null)}
      open={isOpen}
      styles={{
        body: {
          paddingBottom: 80,
        },
      }}
      extra={
        <Space>
          <Button onClick={() => onClose(null)}>Cancel</Button>
          <Button type="primary" onClick={() => form.submit()} htmlType="submit">
            Confirm
          </Button>
        </Space>
      }
    >
      <Card style={{ maxWidth: 330, marginBottom: 20 }}>
        <Row>
          <Title level={5} style={{ margin: "0 0 6px 0" }}>
            Trigger recommendation
          </Title>
          {recommendation ? (
            <div style={{ width: "100%" }}>
              <Paragraph style={{ marginBottom: 6 }}>
                In the reviewed videos, visualizations of <Text strong>{recommendation.labels.join(", ")}</Text> appeared {recommendation.total} times, most often:
              </Paragraph>
              <ul style={{ paddingLeft: 18, margin: "0 0 6px 0" }}>
                {recommendation.patterns.map((p) => (
                  <li key={p.text}><Text strong>{p.text}</Text> <Text type="secondary">{p.percent}% ({p.count})</Text></li>
                ))}
              </ul>
              {recommendation.medianDuration !== null && (
                <Paragraph style={{ marginBottom: 0 }}>Typical duration: about {recommendation.medianDuration} s.</Paragraph>
              )}
              <Text type="secondary" style={{ fontSize: 11 }}>
                Source: {summary?.annotations} annotations from {summary?.videos} videos of the systematic review.
              </Text>
            </div>
          ) : (
            <Paragraph style={{ marginBottom: 0 }}>
              {summary ? "The review has no annotations for this kind of data." : "Loading the review data…"}
            </Paragraph>
          )}
        </Row>
      </Card>
      <AIChat
        onAddTriggerFromAI={onAddTriggerFromAI}
        onAddTriggerCompArrayFromAI={onAddTriggerCompArrayFromAI} />
      <Form
        onFinish={onFormFinish}
        labelCol={{ span: 6 }}
        wrapperCol={{ span: 18 }}
        form={form}
        name={triggerFormName}
        style={{ maxWidth: 330 }}
        autoComplete="off"
      >
        <Paragraph type="secondary" style={{ fontSize: 12, marginBottom: 12 }}>
          Conditions are checked on the race leader. <Text code>raceProgress</Text> (% of the race distance), <Text code>distanceRemaining</Text>, <Text code>lapProgress</Text> (m since the last wall) and <Text code>distanceToNextTurn</Text> (no value on the last lap, so never in a one-lap race) are computed from the race distance and the lap length, so a trigger built on them means the same thing in a 50 m and in a 200 m race. <Text code>distanceSwam</Text> is an absolute distance.
        </Paragraph>
        <Form.List name={triggerFormListName}>
          {(fields, { add, remove }) => (
            <div style={{ display: 'flex', rowGap: 16, flexDirection: 'column' }}>
              {fields.map((field) => (
                <Card
                  size="small"
                  title={<Row><b>{`TriggerComp ${field.name + 1}`}</b></Row>}
                  key={field.key}
                  extra={
                    <CloseOutlined
                      onClick={() => {
                        remove(field.name);
                        setIsStartDuration(isStartDuration.splice(field.name, 1))
                      }}
                    />
                  }
                >
                  <Form.Item
                    name={[field.name, 'name']}
                    label='Name'
                    rules={[{ required: true, message: 'Please enter trigger name' }]}
                  >
                    <Input size="small" placeholder="Please enter trigger name" />
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'triggerType']}
                    label="Type"
                    rules={[{ required: true, message: 'Please select a trigger type' }]}
                  >
                    <Select
                      size="small"
                      placeholder="Please select a type"
                      onChange={(value) => onTriggerTypeChange(field.name, value)}
                      options={optionsTriggerType.map((t) => ({ label: t, value: t }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'priority']}
                    label="priority"
                    rules={[{ required: true, message: 'Please select the priority' }]}
                  >
                    <InputNumber size="small" min={1} max={fields.length} changeOnWheel={true} />
                  </Form.Item>

                  <Form.Item>
                    <Row><b>Start Trigger</b></Row>
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'subjectStart']}
                    label="Subject"
                    rules={[{ required: true, message: 'Please select the subject for start trigger.' }]}
                  >
                    <Select
                      size="small"
                      placeholder="Please select subject"
                      onChange={(e) => { setSubjectStartValue(e) }}
                      options={optionsSubjectNoDuration.map((t) => ({ label: t, value: t }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'compareStart']}
                    label="Compare"
                    rules={[{ required: true, message: 'Please select the compare for start trigger.' }]}
                  >
                    <Select
                      size="small"
                      placeholder="Please select compare"
                      options={form.getFieldValue([triggerFormListName, field.name, 'subjectStart']) === SUBJECT_event ? optionsCompareOnlyEqual.map((t) => ({ label: t, value: t })) : optionsCompare.map((t) => ({ label: t, value: t }))}
                    />
                  </Form.Item>

                  <Form.Item
                    noStyle
                    shouldUpdate={(prev, cur) =>
                      prev?.[triggerFormListName]?.[field.name]?.subjectStart !== cur?.[triggerFormListName]?.[field.name]?.subjectStart}
                  >
                    {() => {
                      const subject = form.getFieldValue([triggerFormListName, field.name, 'subjectStart'])
                      return (
                        <Form.Item
                          name={[field.name, 'valueStart']}
                          label="Value"
                          rules={[{ required: true, message: 'Please select the value for start trigger.' }]}
                        >
                          {
                            subject === SUBJECT_event ?
                              <Select
                                size="small"
                                placeholder="Please select event"
                                options={optionsEvent.map((t) => ({ label: t, value: t }))}
                              /> :
                              <InputNumber
                                size="small"
                                min={-400}
                                max={400}
                                step={getNumberStep(subject)}
                                changeOnWheel={true}
                                addonAfter={getNumberUnit(subject) || undefined}
                                placeholder={subject ? `value in ${getNumberUnit(subject) || "units"}` : "select a subject first"}
                              />
                          }
                        </Form.Item>
                      )
                    }}
                  </Form.Item>

                  <Form.Item>
                    <Row><b>End Trigger</b></Row>
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'subjectEnd']}
                    label="Subject"
                    rules={[{ required: true, message: 'Please select the subject for end trigger.' }]}
                  >
                    <Select
                      size="small"
                      placeholder="Please select subject"
                      disabled={isStartDuration[field.name]}
                      onChange={(e) => { setSubjectEndValue(e) }}
                      options={isStartDuration[field.name] ? optionsSubjectDuration.map((t) => ({ label: t, value: t })) : optionsSubjectNoDuration.map((t) => ({ label: t, value: t }))}
                    />
                  </Form.Item>

                  <Form.Item
                    name={[field.name, 'compareEnd']}
                    label="Compare"
                    rules={[{ required: true, message: 'Please select the compare for end trigger.' }]}
                  >
                    <Select
                      size="small"
                      placeholder="Please select compare"
                      disabled={isStartDuration[field.name]}
                      options={subjectStartValue === "event" ? optionsCompareOnlyEqual.map((t) => ({ label: t, value: t })) : optionsCompare.map((t) => ({ label: t, value: t }))}
                    />
                  </Form.Item>

                  <Form.Item
                    noStyle
                    shouldUpdate={(prev, cur) =>
                      prev?.[triggerFormListName]?.[field.name]?.subjectEnd !== cur?.[triggerFormListName]?.[field.name]?.subjectEnd ||
                      prev?.[triggerFormListName]?.[field.name]?.triggerType !== cur?.[triggerFormListName]?.[field.name]?.triggerType}
                  >
                    {() => {
                      const subject = form.getFieldValue([triggerFormListName, field.name, 'subjectEnd'])
                      const isDuration = form.getFieldValue([triggerFormListName, field.name, 'triggerType']) === TRIGGER_COMP_START_DURATION
                      return (
                        <Form.Item
                          name={[field.name, 'valueEnd']}
                          label={isDuration ? "Duration" : "Value"}
                          rules={[{ required: true, message: 'Please select the value for end trigger.' }]}
                        >
                          {
                            subject === SUBJECT_event ?
                              <Select
                                size="small"
                                placeholder="Please select event"
                                options={optionsEvent.map((t) => ({ label: t, value: t }))}
                              /> :
                              <InputNumber
                                size="small"
                                min={isDuration ? 0 : -400}
                                max={isDuration ? 50 : 400}
                                step={getNumberStep(isDuration ? SUBJECT_DURATION : subject)}
                                changeOnWheel={true}
                                addonAfter={getNumberUnit(isDuration ? SUBJECT_DURATION : subject) || undefined}
                                placeholder={isDuration ? "seconds" : subject ? `value in ${getNumberUnit(subject) || "units"}` : "select a subject first"}
                              />
                          }
                        </Form.Item>
                      )
                    }}
                  </Form.Item>
                </Card>
              ))}

              <Button type="dashed" onClick={() => {
                add()
                setIsStartDuration([...isStartDuration, undefined])
              }} block>
                + Add a New Trigger for this Visualization
              </Button>
            </div>
          )}
        </Form.List>
      </Form>
    </Drawer >
  );
};

export default TriggerDrawer;